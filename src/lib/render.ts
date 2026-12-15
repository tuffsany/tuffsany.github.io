// src/lib/render.ts
// Shared helpers for the account page and the admin dashboard.
import { supabase } from './supabase';

export type Photo = { id: string; alt: string; src: string };
export type Msg = {
  id: string;
  request_id: string;
  created_at: string;
  sender: 'admin' | 'customer';
  body: string;
};

export const STATUS_LABEL: Record<string, string> = {
  new: 'Received',
  in_progress: 'In progress',
  complete: 'Complete',
};

// Everything from the database is user-supplied text, so escape it before using innerHTML.
export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Only trust links to your own Cloudinary account.
const CLOUDINARY_PREFIX = 'https://res.cloudinary.com/dp61tlrci/';
const isSafeSrc = (s: unknown): s is string =>
  typeof s === 'string' && s.startsWith(CLOUDINARY_PREFIX);

export function photoHtml(p: Photo) {
  if (!p || !isSafeSrc(p.src)) return `<span>${esc(p?.alt ?? 'Invalid photo')}</span>`;
  const thumb = p.src.replace(
    '/image/upload/',
    '/image/upload/c_fill,w_160,h_112,g_auto,f_auto,q_auto/'
  );
  return `<a href="${esc(p.src)}" target="_blank" rel="noopener" title="${esc(p.alt)} (open full size)">
    <img src="${esc(thumb)}" alt="${esc(p.alt)}" width="80" height="56" />
  </a>`;
}

// viewer = who is looking at the page, so their own messages are labelled "You".
export function threadHtml(requestId: string, msgs: Msg[], viewer: 'admin' | 'customer') {
  const items = msgs
    .map((m) => {
      const who = m.sender === viewer ? 'You' : viewer === 'admin' ? 'Customer' : 'Print shop';
      return `<div class="msg ${esc(m.sender)}">
        <small>${who} · ${esc(new Date(m.created_at).toLocaleString())}</small>
        <p>${esc(m.body)}</p>
      </div>`;
    })
    .join('');

  return `<div class="thread">
    <h4>Messages</h4>
    ${items || '<p class="empty">No messages yet.</p>'}
    <div class="reply" data-request="${esc(requestId)}">
      <textarea rows="2" maxlength="2000" placeholder="Write a message…"></textarea>
      <button type="button" class="shop-btn">Send</button>
    </div>
  </div>`;
}

export function bindReplies(root: HTMLElement, sender: Msg['sender'], onSent: () => void) {
  root.querySelectorAll<HTMLElement>('.reply').forEach((box) => {
    const btn = box.querySelector('button')!;
    const input = box.querySelector('textarea')!;
    btn.addEventListener('click', async () => {
      const body = input.value.trim();
      if (!body) return;
      btn.disabled = true;
      const { error } = await supabase
        .from('messages')
        .insert({ request_id: box.dataset.request, sender, body });
      btn.disabled = false;
      if (error) {
        alert(error.message);
        return;
      }
      onSent();
    });
  });
}

// Fetch the messages for a set of requests and group them by request id.
export async function loadMessages(requestIds: string[]) {
  const grouped: Record<string, Msg[]> = {};
  if (!requestIds.length) return grouped;
  const { data, error } = await supabase
    .from('messages')
    .select('*')
    .in('request_id', requestIds)
    .order('created_at', { ascending: true });
  if (error) {
    console.error('Could not load messages:', error);
    alert('Could not load messages: ' + error.message);
  }
  (data as Msg[] | null)?.forEach((m) => (grouped[m.request_id] ??= []).push(m));
  return grouped;
}