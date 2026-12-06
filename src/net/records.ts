import type { GhostData } from '../game/ghost';
import { post } from './cloud';

/** World records per course, kept by the room server. Cached here; refreshed when menus open. */

export interface WorldRecord {
  name: string;
  time: number;
  online: boolean;
}
export type CourseRecords = { lap?: WorldRecord; race?: WorldRecord };

export class Records {
  book: Record<string, CourseRecords> = {};
  /** Time Trial world records by course key. */
  tt: Record<string, { name: string; time: number }> = {};
  private fetched = 0;
  onChange: () => void = () => {};

  async refresh(force = false): Promise<void> {
    if (!force && performance.now() - this.fetched < 30_000) return;
    this.fetched = performance.now();
    const r = await post<{ records: Record<string, CourseRecords>; tt?: Record<string, { name: string; time: number }> }>('records', {});
    if ('records' in r) {
      this.book = r.records;
      this.tt = r.tt ?? {};
      this.onChange();
    }
  }

  get(course: string): CourseRecords {
    return this.book[course] ?? {};
  }

  /** Upload a Time Trial run (kept if it's your best). */
  async ttSubmit(ghost: GhostData): Promise<{ rank: number; pb: boolean; wr: boolean; top: { name: string; time: number }[] } | null> {
    const r = await post<{ rank: number; pb: boolean; wr: boolean; top: { name: string; time: number }[] }>('tt', { ghost });
    if (!('rank' in r)) return null;
    if (r.top[0]) this.tt[ghost.course] = r.top[0];
    this.onChange();
    return r;
  }

  /** The world-record ghost for a course key. */
  async ttGhost(course: string): Promise<GhostData | null> {
    const r = await post<{ ghost: GhostData | null }>('ttghost', { course });
    return 'ghost' in r ? r.ghost : null;
  }

  /** Top 10 Time Trial times for a course key. */
  async ttTop(course: string): Promise<{ name: string; time: number }[]> {
    const r = await post<{ top: { name: string; time: number }[] }>('ttboard', { course });
    return 'top' in r ? r.top : [];
  }

  /** Offer a solo result. Online results are recorded by the server itself. */
  async submit(course: string, name: string, lap: number, race: number, laps: number): Promise<{ lap: boolean; race: boolean } | null> {
    const r = await post<{ lap: boolean; race: boolean; records: CourseRecords }>('record', { course, name, lap, race, laps });
    if (!('records' in r)) return null;
    this.book[course] = r.records;
    this.onChange();
    return { lap: r.lap, race: r.race };
  }
}
