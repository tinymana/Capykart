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
  private fetched = 0;
  onChange: () => void = () => {};

  async refresh(force = false): Promise<void> {
    if (!force && performance.now() - this.fetched < 30_000) return;
    this.fetched = performance.now();
    const r = await post<{ records: Record<string, CourseRecords> }>('records', {});
    if ('records' in r) {
      this.book = r.records;
      this.onChange();
    }
  }

  get(course: string): CourseRecords {
    return this.book[course] ?? {};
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
