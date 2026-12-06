/**
 * Sharing pictures (photo mode, brag certificates): the phone's share sheet where there is one
 * (Messages, email, AirDrop, Save Image), otherwise a download. Built synchronously from the
 * tap so iPhone Safari still counts it as the user's own action.
 */
export function shareCanvas(c: HTMLCanvasElement, name: string, text: string, type: 'image/png' | 'image/jpeg' = 'image/png'): void {
  const url = c.toDataURL(type, 0.92);
  try {
    const bin = atob(url.slice(url.indexOf(',') + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const file = new File([bytes], name, { type });
    const nav = navigator as Navigator & { canShare?(d: ShareData): boolean };
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      void nav.share({ files: [file], title: 'Capy Kart', text }).catch(() => undefined);
      return;
    }
  } catch {
    /* fall back to a download */
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
}

/** A file-name-safe slug. */
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'capy';
