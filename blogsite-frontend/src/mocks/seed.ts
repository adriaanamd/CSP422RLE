import { dateOffset, toUTC } from "../lib/dates";
import type { Comment, Day, Post, Profile, State } from "../types/domain";

type Story = {
  slug: string;
  title: string;
  excerpt: string;
  asset: string;
  category: string;
  date: string;
  body: string;
};

const stories: Story[] = [
  {
    slug: "first-steps",
    title: "First Steps into the Workplace",
    excerpt:
      "A new desk, unfamiliar faces, and the quiet excitement of starting something new. Here’s how my first week went.",
    asset: "office",
    category: "Week 01",
    date: "2026-08-10",
    body: "The first morning started with getting set up: accounts, a development environment, and a tour of the team’s workflow. What mattered most wasn’t memorizing the tools, but understanding whom to ask when I got stuck.\n\n## A small win\n\nBy Friday, I could run the project locally and explain the purpose of the main modules. I wrote down the setup steps while they were still fresh so the next newcomer wouldn’t have to guess.",
  },
  {
    slug: "the-art-of-debugging",
    title: "The Art of Debugging",
    excerpt:
      "My first real debugging task taught me that asking better questions is often more useful than writing more code.",
    asset: "debug",
    category: "Week 02",
    date: "2026-08-17",
    body: "I spent the morning chasing a confusing behavior on a demo project. Instead of changing the code immediately, I narrowed it down to a small, repeatable case.\n\n## What helped\n\n- Write down the expected result.\n- Change one variable at a time.\n- Share what you already tried before asking for help.\n\nThe fix was small. The approach was the part worth keeping.",
  },
  {
    slug: "beyond-the-code",
    title: "Beyond the Code",
    excerpt:
      "A reflection on feedback, collaboration, and the small habits that make a bigger difference than I expected.",
    asset: "reflection",
    category: "Week 03",
    date: "2026-08-24",
    body: "This week was about learning to communicate unfinished work. A short summary of what changed, why, and what still needed review made discussions less stressful.\n\n## A habit to keep\n\nAt the end of each day, I write down one thing I learned and one thing I want to ask tomorrow. The notes are a small reminder of how much progress happens between milestones.",
  },
];

function createPosts(): Post[] {
  const posts: Post[] = stories.map((story, index) => ({
    id: `story-${index}`,
    slug: story.slug,
    title: story.title,
    excerpt: story.excerpt,
    cover: `/journal/${story.asset}.webp`,
    category: story.category,
    date: story.date,
    body: story.body,
    status: "Published" as const,
    pinned: index === 0,
    youtube: "",
    views: [124, 98, 76][index],
    likes: [16, 12, 9][index],
    plays: 0,
    events: [{ date: story.date, type: "views" as const }],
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

  return posts;
}

function createDates(): string[] {
  return Array.from({ length: 25 }, (_, index) => dateOffset(-index - 1))
    .filter((date) => {
      const weekday = new Date(`${date}T00:00Z`).getUTCDay();
      return ![0, 6].includes(weekday);
    })
    .slice(0, 12);
}

function createDays(dates: string[]): Day[] {
  return dates.map((date, index) => ({
    id: `day-${index}`,
    date,
    inAt: toUTC(`${date}T08:00`),
    outAt: toUTC(`${date}${index === 0 ? "T16:45" : "T17:00"}`),
    noon: true,
    breakMinutes: 60,
    other: 0,
    credited: index < 2 ? 0 : 480,
    status: index < 2 ? "Pending reconciliation" : "Credited",
    reference: index < 2 ? "" : "Demo signed DTR",
  }));
}

function createComments(): Comment[] {
  return [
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
  ];
}

function createProfile(dates: string[]): Profile {
  return {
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
  };
}

function createAudit(days: Day[]) {
  return [
    {
      id: "example-audit",
      date: days[0].outAt,
      actor: "Adriaan M. Dimate",
      action: "Initialized",
      entity: "Practicum",
      record: "demo",
      summary: "Loaded demonstration attendance and journal records.",
    },
  ];
}

export function seed(): State {
  const dates = createDates();
  const days = createDays(dates);

  return {
    days,
    posts: createPosts(),
    comments: createComments(),
    profile: createProfile(dates),
    audit: createAudit(days),
    reacted: [],
  };
}
