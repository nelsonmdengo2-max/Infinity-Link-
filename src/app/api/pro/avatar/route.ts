import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

/**
 * Profile photo upload for professionals.
 * The client resizes/crops the image locally (max 512px JPEG) and posts it as a
 * data URL, which we persist on ProfessionalProfile.avatarUrl. Storing the data
 * URL keeps uploads working on serverless (no writable filesystem, no external
 * storage dependency) and renders everywhere with a plain <img>.
 */
const MAX_DECODED_BYTES = 750_000; // ~750 KB after base64 decode
const DATA_URL_RE = /^data:image\/(png|jpe?g|webp);base64,/;

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
  }
  const pro = session.professionalProfile;
  if (!pro) {
    return NextResponse.json({ error: 'Only professionals can update the profile photo here.' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const image = (body as { image?: unknown })?.image;
  if (typeof image !== 'string' || !DATA_URL_RE.test(image)) {
    return NextResponse.json({ error: 'Unsupported image format. Use JPG, PNG or WebP.' }, { status: 400 });
  }

  const base64 = image.slice(image.indexOf(',') + 1);
  const decodedBytes = Math.floor((base64.length * 3) / 4);
  if (!base64 || decodedBytes < 1000) {
    return NextResponse.json({ error: 'The image looks empty. Choose another photo.' }, { status: 400 });
  }
  if (decodedBytes > MAX_DECODED_BYTES) {
    return NextResponse.json({ error: 'Photo is too large even after compression. Try a smaller one.' }, { status: 413 });
  }

  await db.professionalProfile.update({
    where: { id: pro.id },
    data: { avatarUrl: image },
  });

  revalidatePath('/pro');
  revalidatePath('/professionals');
  revalidatePath('/services');
  revalidatePath(`/pro/${pro.slug}`);

  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  const session = await getSession();
  if (!session || !session.professionalProfile) {
    return NextResponse.json({ error: 'Not allowed.' }, { status: 403 });
  }
  const pro = session.professionalProfile;
  await db.professionalProfile.update({
    where: { id: pro.id },
    data: { avatarUrl: null },
  });
  revalidatePath('/pro');
  revalidatePath('/professionals');
  revalidatePath(`/pro/${pro.slug}`);
  return NextResponse.json({ ok: true });
}
