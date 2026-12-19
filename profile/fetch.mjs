// Reads public GitHub data and saves it to profile/data/github.json.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const here = (p) => new URL(p, import.meta.url);
const { username } = JSON.parse(await readFile(here('config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('No GITHUB_TOKEN: nothing fetched. Cards without data will be marked "Sample data".');
  process.exit(0);
}

async function gql(query, variables) {
  const res = await fetch(process.env.GITHUB_GRAPHQL_URL || 'https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'content-type': 'application/json', 'user-agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors || !body.data?.user) {
    throw new Error(`GitHub API error (${res.status}): ${JSON.stringify(body.errors ?? body.message ?? body)}`);
  }
  return body.data.user;
}

export const MAIN = `query ($login: String!) {
  user(login: $login) {
    followers { totalCount }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      contributionYears
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`;
export const REPOS = `query ($login: String!, $after: String) {
  user(login: $login) {
    repositories(first: 100, after: $after, ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes { stargazerCount languages(first: 30) { edges { size node { name } } } }
    }
  }
}`;
export const commitsQuery = (years) => `query ($login: String!) {
  user(login: $login) {
${years.map((y) => `    y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") { totalCommitContributions }`).join('\n')}
  }
}`;

const main = await gql(MAIN, { login: username });
const nodes = [];
let repoCount = 0;
for (let after = null; ; ) {
  const { repositories: r } = await gql(REPOS, { login: username, after });
  repoCount = r.totalCount;
  nodes.push(...r.nodes);
  if (!r.pageInfo.hasNextPage) break;
  after = r.pageInfo.endCursor;
}
const years = main.contributionsCollection.contributionYears;
const perYear = years.length ? await gql(commitsQuery(years), { login: username }) : {};

const languages = {};
for (const repo of nodes) for (const { size, node } of repo.languages.edges) languages[node.name] = (languages[node.name] ?? 0) + size;

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const cal = main.contributionsCollection.contributionCalendar;
const data = {
  followers: main.followers.totalCount,
  stats: {
    commits: Object.values(perYear).reduce((a, y) => a + y.totalCommitContributions, 0),
    prs: main.pullRequests.totalCount,
    issues: main.issues.totalCount,
    stars: nodes.reduce((a, r) => a + r.stargazerCount, 0),
    repos: repoCount,
  },
  languages,
  calendar: {
    total: cal.totalContributions,
    days: cal.weeks.flatMap((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: LEVEL[d.contributionLevel] }))),
  },
};
await mkdir(here('data/'), { recursive: true });
await writeFile(here('data/github.json'), JSON.stringify(data, null, 1));
console.log('Saved profile/data/github.json', data.stats);
