import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { getSession } from "@/lib/auth";
import { VENDOR_ORDER_TRANSITIONS, DELIVERY_STATUS } from "@/lib/constants";
import { isUuid } from "@/lib/ids";
import { notifyUser } from "@/lib/notify";

class HttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function fail(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
  return NextResponse.json({ error: e instanceof Error ? e.message : "Server error" }, { status: 500 });
}

const VALID_DELIVERY_STATUSES: string[] = Object.values(DELIVERY_STATUS);

/** Applies a vendor-order status change after checking the allowed transitions. */
async function transitionVendorOrder(id: string, current: string, next: string): Promise<{ fulfilled: boolean }> {
  const allowed = VENDOR_ORDER_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) throw new HttpError(`Cannot move vendor order from ${current} to ${next}`, 400);
  await db.vendorOrder.update({
    where: { id },
    data: { status: next, ...(next === "DELIVERED" ? { fulfillmentStatus: "FULFILLED" } : {}) },
  });
  return { fulfilled: next === "DELIVERED" };
}

/** Order status follows the vendor sub-orders (COMPLETED only when all delivered). */
async function syncOrderStatus(orderId: string, justDelivered: boolean): Promise<void> {
  if (!justDelivered) {
    await db.order.update({ where: { id: orderId }, data: { status: "PROCESSING" } });
    return;
  }
  const vendorOrders = await db.vendorOrder.findMany({ where: { orderId }, select: { status: true } });
  const allDelivered = vendorOrders.length > 0 && vendorOrders.every((vo) => vo.status === "DELIVERED");
  await db.order.update({
    where: { id: orderId },
    data: { status: allDelivered ? "COMPLETED" : "PARTIALLY_FULFILLED" },
  });
}

async function recordHistory(orderId: string, status: string, note: string): Promise<void> {
  await db.orderStatusHistory.create({ data: { orderId, status, note } });
}

/**
 * PATCH /api/vendor/orders {vendorOrderId, action: "process"|"ship"|"mark_delivered"|"complete"|"tracking", deliveryStatus?, note?}
 * Vendor-managed delivery: vendor advances fulfillment + delivery statuses
 * (spec §12). Customer is notified at each step.
 */
export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) throw new HttpError("Login required", 401);
    if (!session.vendorProfile) throw new HttpError("Vendor profile required", 403);
    const vendor = session.vendorProfile;

    const body = (await req.json()) as { vendorOrderId?: string; action?: string; deliveryStatus?: string; note?: string };
    if (body.vendorOrderId !== undefined && !isUuid(body.vendorOrderId)) throw new HttpError("Invalid vendor order id", 400);
    const vo = await db.vendorOrder.findUnique({
      where: { id: body.vendorOrderId ?? "" },
      include: { order: { select: { id: true, userId: true } }, delivery: true },
    });
    if (!vo || vo.vendorProfileId !== vendor.id) throw new HttpError("Vendor order not found", 404);
    const action = body.action ?? "";

    if (action === "tracking") {
      if (!body.deliveryStatus) throw new HttpError("deliveryStatus required", 400);
      if (!VALID_DELIVERY_STATUSES.includes(body.deliveryStatus)) throw new HttpError("Invalid deliveryStatus", 400);
      let delivery = vo.delivery;
      if (!delivery) {
        delivery = await db.delivery.create({
          data: {
            vendorOrderId: vo.id,
            method: vo.deliveryMethod,
            status: "AWAITING_ASSIGNMENT",
            fee: vo.deliveryFee,
            trackingCode: `IL-TRK-${vo.subOrderNumber.slice(-8)}`,
          },
        });
      }
      await db.delivery.update({ where: { id: delivery.id }, data: { status: body.deliveryStatus } });
      await db.deliveryTrackingEvent.create({ data: { deliveryId: delivery.id, status: body.deliveryStatus, note: body.note ?? null } });

      if (body.deliveryStatus === "DELIVERED") {
        await transitionVendorOrder(vo.id, vo.status, "DELIVERED");
        await syncOrderStatus(vo.order.id, true);
        await recordHistory(vo.order.id, "DELIVERED", `${vo.subOrderNumber} delivered`);
      } else if (body.deliveryStatus === "IN_TRANSIT" || body.deliveryStatus === "OUT_FOR_DELIVERY") {
        if (vo.status === "PENDING" || vo.status === "PROCESSING") {
          await transitionVendorOrder(vo.id, vo.status, "SHIPPED");
        }
        await syncOrderStatus(vo.order.id, false);
      } else if (body.deliveryStatus === "ASSIGNED" || body.deliveryStatus === "PICKED_UP") {
        if (vo.status === "PENDING") {
          await transitionVendorOrder(vo.id, vo.status, "PROCESSING");
        }
      }
      await notifyUser({
        userId: vo.order.userId,
        type: "DELIVERY",
        title: "Delivery update",
        body: `${vo.subOrderNumber}: ${body.deliveryStatus.replaceAll("_", " ").toLowerCase()}`,
        link: "/account",
      });
      return NextResponse.json({ ok: true });
    }

    let delivered = false;
    let historyStatus = action.toUpperCase();
    switch (action) {
      case "process":
        await transitionVendorOrder(vo.id, vo.status, "PROCESSING");
        await syncOrderStatus(vo.order.id, false);
        break;
      case "ship":
        await transitionVendorOrder(vo.id, vo.status, "SHIPPED");
        await syncOrderStatus(vo.order.id, false);
        break;
      case "mark_delivered":
        await transitionVendorOrder(vo.id, vo.status, "DELIVERED");
        delivered = true;
        historyStatus = "DELIVERED";
        break;
      case "complete":
        // VendorOrder has no COMPLETED state — completion means delivered & fulfilled.
        // Idempotent when already delivered (frozen UI still shows the button).
        if (vo.status === "DELIVERED") {
          await db.vendorOrder.update({ where: { id: vo.id }, data: { fulfillmentStatus: "FULFILLED" } });
          historyStatus = "DELIVERED";
        } else {
          await transitionVendorOrder(vo.id, vo.status, "DELIVERED");
          delivered = true;
          historyStatus = "DELIVERED";
        }
        break;
      default:
        throw new HttpError("Unknown action", 400);
    }
    if (delivered) {
      await syncOrderStatus(vo.order.id, true);
    }
    await recordHistory(vo.order.id, historyStatus, `${vo.subOrderNumber} → ${historyStatus.toLowerCase()}`);
    await notifyUser({
      userId: vo.order.userId,
      type: "ORDER",
      title: "Order update",
      body: `${vo.subOrderNumber}: ${historyStatus.replaceAll("_", " ").toLowerCase()}`,
      link: "/account",
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
