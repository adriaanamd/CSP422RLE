export type Role = "student" | "adviser";

export type Status =
  | "Not started"
  | "Clocked in"
  | "Incomplete"
  | "Pending reconciliation"
  | "Credited"
  | "Corrected";

export type Evidence = {
  key: string;
  bytes: number;
  mime: string;
  checksum: string;
  received: string;
  reported: string;
  revision: number;
};

export type Day = {
  id: string;
  date: string;
  inAt: string;
  outAt: string;
  noon: boolean | null;
  breakMinutes: number;
  other: number;
  credited: number;
  status: Status;
  inImage?: Evidence;
  outImage?: Evidence;
  reference?: string;
  version?: number;
};

export type PostEvent = {
  date: string;
  type: "views" | "likes" | "plays";
};

export type Post = {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  body: string;
  cover: string;
  category: string;
  date: string;
  status: "Draft" | "Published" | "Archived";
  pinned: boolean;
  youtube: string;
  views: number;
  likes: number;
  plays: number;
  events: PostEvent[];
};

export type Comment = {
  id: string;
  postId: string;
  name: string;
  text: string;
  date: string;
  status: "Pending" | "Approved" | "Rejected";
};

export type Profile = {
  company: string;
  logo: string;
  address: string;
  department: string;
  position: string;
  supervisor: string;
  designation: string;
  contact: string;
  start: string;
  end: string;
  student: string;
  studentId: string;
  program: string;
  section: string;
  adviser: string;
  hours: number;
  breakDefault: number;
  dailyCap: number;
  weekends: boolean;
  publicPlacement: string;
};

export type Invitation = {
  email: string;
  token: string;
  created: string;
  expiresAt?: string;
  status: "Pending" | "Accepted" | "Revoked";
};

export type Audit = {
  id: string;
  date: string;
  actor: string;
  action: string;
  entity: string;
  record: string;
  summary: string;
  reason?: string;
  before?: unknown;
  after?: unknown;
};

export type AdviserAccount = {
  email: string;
  name: string;
  passwordHash: string;
};

export type State = {
  days: Day[];
  posts: Post[];
  comments: Comment[];
  profile: Profile;
  invitation?: Invitation;
  adviserAccount?: AdviserAccount;
  audit: Audit[];
  reacted: string[];
};
