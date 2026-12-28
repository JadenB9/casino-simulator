// Who is put together from what: every person is a body (their clothes, hands and any bare skin)
// and a head, two files on one skeleton per sex (scripts/assets-people.mjs), so any head goes on
// any body of its sex.
//
// An outfit id picks both. A Look's own ids (shared/src/look.ts) name a body and the face that goes
// with it. The staff's uniforms are `staff:<uniform>`, with a face dealt after it (`staff:vest:3`),
// and `<outfit>@<head>` puts a head of the caller's choice on an outfit; neither is ever stored or
// sent, they are only how this client draws the people it makes up itself.

import { OUTFITS, type Body } from '../../../../shared/src/look.ts';

export type UniformId = 'vest' | 'blazer';

/** The heads, per body: the players' five or three first, then the ones only staff and guests wear. */
export const HEADS: Record<Body, readonly string[]> = {
  m: ['suit', 'casual', 'hoodie', 'punk', 'beach', 'bald', 'fade', 'crop', 'wave', 'beard'],
  f: ['dress', 'smart', 'punk', 'tail', 'long', 'updo', 'bun'],
};

/** The faces the staff are dealt, per body. */
export const STAFF_FACES: Record<Body, readonly string[]> = {
  m: ['crop', 'beard', 'suit', 'fade', 'wave', 'bald', 'casual'],
  f: ['bun', 'smart', 'tail', 'updo', 'long'],
};

/** The Look.outfit that dresses a character in a uniform, with the `face`th of the staff's faces. */
export function uniformOutfit(u: UniformId, face = 0): string {
  return face ? `staff:${u}:${face}` : `staff:${u}`;
}

/** An outfit with a head of the caller's choice on it (see HEADS). */
export function withHead(outfit: string, head: string): string {
  return `${outfit}@${head}`;
}

export interface Cast {
  /** The body's file and the head's (`person-<body>.glb`, `person-head-<head>.glb`). */
  body: string;
  head: string;
  /** A brass name badge on the breast (the blazer's; the waistcoats have theirs sewn on). */
  badge: boolean;
  uniform: UniformId | null;
}

/** The pieces an outfit id is made of; an unknown one gets the body's first. */
export function castOf(body: Body, outfit: string): Cast {
  const staff = /^staff:(vest|blazer)(?::(\d+))?$/.exec(outfit);
  if (staff) {
    const uniform = staff[1] as UniformId;
    const faces = STAFF_FACES[body];
    const head = faces[Number(staff[2] ?? 0) % faces.length]!;
    return { body: uniform === 'vest' ? `${body}-vest` : body === 'f' ? 'f-smart' : 'm-suit', head: `${body}-${head}`, badge: uniform === 'blazer', uniform };
  }
  const [id, own] = outfit.split('@') as [string, string | undefined];
  const known = (OUTFITS[body] as readonly string[]).includes(id) ? id : body === 'f' ? 'smart' : 'suit';
  return { body: `${body}-${known}`, head: `${body}-${own && HEADS[body].includes(own) ? own : known}`, badge: false, uniform: null };
}

/** `outfit` on someone whose own outfit is `own`: other clothes, the same face. */
export function keepFace(body: Body, outfit: string, own: string): string {
  return outfit === own ? outfit : withHead(outfit, castOf(body, own).head.slice(2));
}
