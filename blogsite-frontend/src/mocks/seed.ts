import type { Day, Post, State } from "../types/domain";
import { dateOffset, toUTC } from "../lib/dates";

const stories = [
  [
    "first-steps",
    "First Steps into the Workplace",
    "A new desk, unfamiliar faces, and the quiet excitement of starting something new. Here’s how my first week went.",
    "office",
    "Week 01",
    "2026-08-10",
    "The first morning started with getting set up: accounts, a development environment, and a tour of the team’s workflow. What mattered most wasn’t memorizing the tools, but understanding whom to ask when I got stuck.\n\n## A small win\n\nBy Friday, I could run the project locally and explain the purpose of the main modules. I wrote down the setup steps while they were still fresh so the next newcomer wouldn’t have to guess.",
  ],
  [
    "the-art-of-debugging",
    "The Art of Debugging",
    "My first real debugging task taught me that asking better questions is often more useful than writing more code.",
    "debug",
    "Week 02",
    "2026-08-17",
    "I spent the morning chasing a confusing behavior on a demo project. Instead of changing the code immediately, I narrowed it down to a small, repeatable case.\n\n## What helped\n\n- Write down the expected result.\n- Change one variable at a time.\n- Share what you already tried before asking for help.\n\nThe fix was small. The approach was the part worth keeping.",
  ],
  [
    "beyond-the-code",
    "Beyond the Code",
    "A reflection on feedback, collaboration, and the small habits that make a bigger difference than I expected.",
    "reflection",
    "Week 03",
    "2026-08-24",
    "This week was about learning to communicate unfinished work. A short summary of what changed, why, and what still needed review made discussions less stressful.\n\n## A habit to keep\n\nAt the end of each day, I write down one thing I learned and one thing I want to ask tomorrow. The notes are a small reminder of how much progress happens between milestones.",
  ],
];
export function seed(): State {
  const posts: Post[] = stories.map(([slug, title, excerpt, asset, category, date, body], i) => ({
    id: `story-${i}`,
    slug,
    title,
    excerpt,
    cover: `/journal/${asset}.webp`,
    category,
    date,
    body,
    status: "Published",
    pinned: i === 0,
    youtube: "",
    views: [124, 98, 76][i],
    likes: [16, 12, 9][i],
    plays: 0,
    events: [{ date, type: "views" }],
  }));
  posts.push({
    ...posts[2],
    id: "draft-1",
    slug: "keeping-a-learning-log",
    title: "Keeping a Learning Log",
    status: "Draft",
    pinned: false,
    views: 0,
    likes: 0,
    events: [],
  });
  const dates = Array.from({ length: 25 }, (_, i) => dateOffset(-i - 1))
    .filter((d) => ![0, 6].includes(new Date(d + "T00:00Z").getUTCDay()))
    .slice(0, 12);
  const days: Day[] = dates.map((date, i) => ({
    id: `day-${i}`,
    date,
    inAt: toUTC(date + "T08:00"),
    outAt: toUTC(date + (i === 0 ? "T16:45" : "T17:00")),
    noon: true,
    breakMinutes: 60,
    other: 0,
    credited: i < 2 ? 0 : 480,
    status: i < 2 ? "Pending reconciliation" : "Credited",
    reference: i < 2 ? "" : "Demo signed DTR",
  }));
  return {
    days,
    posts,
    comments: [
      {
        id: "comment-1",
        postId: "story-0",
        name: "Sam Reyes",
        text: "Writing down the setup steps is such a useful habit.",
        date: "2026-08-12",
        status: "Approved",
      },
      {
        id: "comment-2",
        postId: "story-1",
        name: "Jamie Cruz",
        text: "I like the idea of changing one variable at a time.",
        date: "2026-08-18",
        status: "Pending",
      },
    ],
    profile: {
      company: "",
      logo: "",
      address: "",
      department: "",
      position: "Software Development Intern",
      supervisor: "",
      designation: "",
      contact: "",
      start: dates.at(-1) ?? "",
      end: "",
      student: "Adriaan M. Dimate",
      studentId: "",
      program: "Bachelor of Science in Computer Science",
      section: "",
      adviser: "Prof. Kenneth V. Bautista",
      hours: 400,
      breakDefault: 60,
      dailyCap: 8,
      weekends: false,
      publicPlacement:
        "An internship journal about applying computer science in a real workplace, learning from the people around me, and reflecting on the small steps along the way.",
    },
    audit: [
      {
        id: "example-audit",
        date: days[0].outAt,
        actor: "Adriaan M. Dimate",
        action: "Initialized",
        entity: "Practicum",
        record: "demo",
        summary: "Loaded demonstration attendance and journal records.",
      },
    ],
    reacted: [],
  };
}
