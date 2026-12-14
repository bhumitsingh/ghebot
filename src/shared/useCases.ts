/**
 * Starter use cases from the Grok Bot docs. Picking one names the bot, sets its job and fills
 * the composer with a starter prompt. Nothing is sent until the user does it.
 * Prompts are written for ghebot, not copied from the docs.
 */
export interface UseCase {
  id: string;
  title: string;
  section: 'apps' | 'repeat' | 'team';
  summary: string;
  /** Becomes the bot's job, so it keeps the goal and the limits. */
  job: string;
  /** Opening message in the composer. */
  prompt: string;
  /** Apps the use case expects. Add them in Settings → Connections first. */
  needsApps?: string[];
}

export const USE_CASE_SECTIONS: Record<UseCase['section'], string> = {
  apps: 'Get help with your work',
  repeat: 'Turn repeated tasks into a bot',
  team: 'Build a team of bots',
};

export const USE_CASE_SECTION_ORDER: UseCase['section'][] = ['apps', 'repeat', 'team'];

export const USE_CASES: UseCase[] = [
  {
    id: 'morning-briefing',
    title: 'Morning briefing',
    section: 'apps',
    summary: 'Summarises overnight changes and flags what needs you.',
    job: 'Each morning, summarise what changed since yesterday and flag what needs my attention. Never send anything.',
    prompt: 'Summarise what changed since yesterday across my inbox, calendar, chat and documents. Flag what needs me. Draft a short team update, but do not send it.',
    needsApps: ['Email', 'Calendar', 'Chat', 'Documents'],
  },
  {
    id: 'inbox-manager',
    title: 'Inbox manager',
    section: 'apps',
    summary: 'Sorts mail, puts urgent threads first and drafts replies for your OK.',
    job: 'Sort my email into urgent, needs reply and FYI. Draft replies for my approval. Never send mail.',
    prompt: 'Sort my unread email into urgent, needs reply and FYI. Draft replies to the urgent ones and send nothing.',
    needsApps: ['Email'],
  },
  {
    id: 'competitive-intelligence',
    title: 'Competitive intelligence',
    section: 'apps',
    summary: 'A weekly list of competitor launches and price changes, with links.',
    job: 'Track the competitors I name each week for launches and price changes. Report with links and what each means for my messaging.',
    prompt: 'Check the competitors I name for launches or price changes this week. Send a short list with links and what each means for our messaging.',
  },
  {
    id: 'travel-coordinator',
    title: 'Travel coordinator',
    section: 'apps',
    summary: 'Finds the two best flight and hotel options. Books nothing.',
    job: 'Find travel options for trips I describe. Give me two choices to pick from. Never book anything.',
    prompt: 'Find flights and a hotel near the centre for the trip I describe. Give me two options. Book nothing.',
  },
  {
    id: 'meeting-prep',
    title: 'Meeting prep',
    section: 'apps',
    summary: 'A one-page brief on attendees, your last contact and open threads.',
    job: 'Before each meeting I name, write a one-page brief on the attendees, our last contact and open threads.',
    prompt: 'Prepare a one-page brief for the meeting I describe: attendees, our last discussion and open threads.',
    needsApps: ['Calendar', 'Email'],
  },
  {
    id: 'sales-development',
    title: 'Sales development',
    section: 'repeat',
    summary: 'Qualifies inbound leads against your ideal customer and drafts every reply.',
    job: 'Qualify inbound leads against my ideal customer profile. Draft every reply for my approval and send none.',
    prompt: 'Qualify the leads I paste against my ideal customer profile. Draft intro replies with free times for good fits and polite declines for the rest. Send nothing.',
  },
  {
    id: 'invoice-coordinator',
    title: 'Invoice coordinator',
    section: 'repeat',
    summary: 'Matches invoices to purchase orders and flags mismatches.',
    job: 'Match invoices to purchase orders and list every mismatch. Approve and pay nothing.',
    prompt: 'Match the invoices I paste to their purchase orders. List mismatches and draft a note for each owner. Approve or pay nothing.',
  },
  {
    id: 'content-marketer',
    title: 'Content marketer',
    section: 'repeat',
    summary: 'Drafts a newsletter and posts in your voice from the week’s work.',
    job: 'Draft newsletters and posts in my voice from the work I share. Publish nothing.',
    prompt: 'From the work I paste, draft a newsletter and three posts in my voice. Publish nothing.',
  },
  {
    id: 'talent-scout',
    title: 'Talent scout',
    section: 'repeat',
    summary: 'A candidate shortlist with outreach drafted. Contacts no one.',
    job: 'Build candidate shortlists against the must-haves I give. Draft outreach for my approval. Contact no one.',
    prompt: 'Shortlist candidates that meet the must-haves I list and draft outreach in my voice. Contact no one.',
  },
  {
    id: 'paid-media',
    title: 'Paid media',
    section: 'repeat',
    summary: 'Recommends budget moves from spend and acquisition cost. Changes no budgets.',
    job: 'Recommend budget moves from spend and acquisition cost for my approval. Change no budgets.',
    prompt: 'Compare monthly spend by campaign with the budget and target acquisition cost I paste. Recommend moves and change nothing.',
  },
  {
    id: 'expense-manager',
    title: 'Expense manager',
    section: 'repeat',
    summary: 'A weekly expense summary with receipts matched and follow-ups drafted.',
    job: 'Summarise expenses each week, match receipts, flag policy exceptions and draft one follow-up per owner. Send none.',
    prompt: 'Build this week’s expense summary from what I paste. Match receipts, flag policy exceptions and draft one follow-up per owner. Send none.',
  },
  {
    id: 'product-performance',
    title: 'Product performance',
    section: 'repeat',
    summary: 'Writes up the likeliest cause of a slowdown, with links.',
    job: 'When performance drops, find the likeliest cause and report it with evidence. Change no production settings.',
    prompt: 'Find the likeliest cause of the slowdown I describe. Report the hotspot with evidence. Change no production settings.',
  },
  {
    id: 'bug-reproduction',
    title: 'Bug reproduction',
    section: 'repeat',
    summary: 'A repro pack with exact steps and browser details.',
    job: 'Reproduce bugs I describe and write exact steps and browser details. Use no customer data.',
    prompt: 'Reproduce the bug I describe. Write exact steps and the browser details. Use no customer data.',
  },
  {
    id: 'account-health',
    title: 'Account health',
    section: 'repeat',
    summary: 'Ranks at-risk and expansion-ready accounts, with evidence.',
    job: 'Rank accounts by churn risk and expansion potential from the data I share, with a next step for each. Contact no one.',
    prompt: 'Rank the accounts I paste by churn risk and expansion potential. Suggest one next step for each. Contact no one.',
  },
  {
    id: 'campaign-team',
    title: 'Campaign team',
    section: 'team',
    summary: 'Launch posts drafted from the numbers and fact-checked before you see them.',
    job: 'Own the weekly launch campaign: pull sign-ups by channel, draft a launch note and three posts, and fact-check them against the numbers.',
    prompt: 'Set up a campaign team: one bot pulls last week’s sign-ups by channel, one drafts a launch note and three posts, and one fact-checks the drafts. Run it Mondays at 9 AM.',
  },
  {
    id: 'month-end-close',
    title: 'Month-end close',
    section: 'team',
    summary: 'Matches invoices, reconciles expenses and lists exceptions for sign-off.',
    job: 'Run the month-end close: match invoices to purchase orders, reconcile expenses with receipts, and list every exception for sign-off.',
    prompt: 'Set up a month-end close team: one bot matches invoices to purchase orders, one reconciles expenses with receipts, and one lists every exception. Run it on the 1st of each month.',
  },
  {
    id: 'support-queue',
    title: 'Support queue',
    section: 'team',
    summary: 'Sorts tickets, drafts replies and reproduces bugs for review.',
    job: 'Work the support queue: sort tickets, draft replies, reproduce bugs in staging and flag help pages that need fixes.',
    prompt: 'Set up a support queue team: one bot sorts tickets and drafts replies, one reproduces bugs in staging, and one flags help pages that need fixes. Run it weekdays at 9 AM.',
  },
];
