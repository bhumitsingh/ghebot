export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

/** Newest first. Add an entry when a release ships. */
export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.1.0',
    date: 'Unreleased',
    changes: [
      'Bots: one chat per bot, with a honeycomb hub, sections, pinning, search and renaming.',
      'Helper bots: Researcher, Coder and Reviewer, each with its own tools.',
      'Approvals and permission modes: ask, auto-edit and read-only, with a denylist.',
      'Providers: NVIDIA NIM, OpenAI-compatible servers and Anthropic.',
      'Settings window with General, Auto-review, Vault and Usage panes.',
    ],
  },
];
