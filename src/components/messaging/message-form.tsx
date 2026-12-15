'use client';

import { useState } from 'react';
import { sendMessageAction } from '@/lib/actions/messages';
import { SubmitButton } from '@/components/submit-button';
import { Textarea } from '@/components/ui/form';

export function SendMessageForm({ conversationId }: { conversationId: string }) {
  const [body, setBody] = useState('');
  return (
    <form action={sendMessageAction} className="flex items-end gap-2">
      <input type="hidden" name="conversationId" value={conversationId} />
      <Textarea
        name="body"
        required
        aria-label="Message"
        placeholder="Write a message..."
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className="min-h-[48px] flex-1"
      />
      <SubmitButton pendingLabel="Sending...">Send</SubmitButton>
    </form>
  );
}
