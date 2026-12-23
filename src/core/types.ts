/** A single sample as read from a file. */
export interface RawPoint {
  lat: number;
  lon: number;
  ele?: number;
  /** Epoch milliseconds. */
  time?: number;
  hr?: number;
}

export interface RawActivity {
  name: string;
  points: RawPoint[];
}

export type Metric = 'pace' | 'hr' | 'elevation' | 'gradient';
