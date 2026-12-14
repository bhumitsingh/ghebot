import type { Conversation } from '../../shared/types';
import { ARTIFACT_KINDS, ARTIFACT_KIND_LABELS, ARTIFACT_TOOL, applyArtifactCall, cleanArtifactId, collectArtifacts, latest } from '../../shared/artifacts';
import type { AgentTool } from './types';

/**
 * Lets the bot make or update an artifact: a page, document, diagram, image or code file the
 * user views in the side panel. It only adds to the chat, so it needs no approval. The
 * version is the call itself; see collectArtifacts.
 */
export function createArtifactTool(conversation: Conversation): AgentTool {
  return {
    spec: {
      name: ARTIFACT_TOOL,
      description:
        'Create or update an artifact the user views in a side panel: a web page (html), a document (markdown), an SVG image (svg), a Mermaid diagram (mermaid) or a code file (code). Call again with the same id to make a new version.',
      parameters: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Short id such as "landing-page". Reuse it to update the same artifact.' },
          title: { type: 'string', description: 'Shown to the user. Needed when creating.' },
          kind: { type: 'string', enum: [...ARTIFACT_KINDS], description: 'Needed when creating.' },
          language: { type: 'string', description: 'For code: the language, such as "python".' },
          content: { type: 'string', description: 'The whole artifact. Use to create it or to rewrite it.' },
          edits: {
            type: 'array',
            description: 'Small changes to the latest version. Each "old" must appear exactly once.',
            items: {
              type: 'object',
              properties: { old: { type: 'string' }, new: { type: 'string' } },
              required: ['old', 'new'],
            },
          },
        },
        required: ['id'],
      },
    },
    requiresApproval: false,
    describe: (args) => ({ tool: ARTIFACT_TOOL, summary: `Save artifact ${String(args.title ?? args.id ?? '')}`, detail: '' }),
    run: async (args) => {
      const id = cleanArtifactId(args.id);
      if (!id) throw new Error('Give the artifact an id, such as "landing-page".');
      const existing = collectArtifacts(conversation.messages).find((artifact) => artifact.id === id);
      const result = applyArtifactCall(existing ? latest(existing) : undefined, args);
      if (!result.ok) throw new Error(result.error);
      const version = (existing?.versions.length ?? 0) + 1;
      const what = ARTIFACT_KIND_LABELS[result.version.kind].toLowerCase();
      return result.created
        ? `Created the ${what} "${result.version.title}" (id ${id}). The user can see it in the artifact panel.`
        : `Saved version ${version} of "${result.version.title}" (id ${id}).`;
    },
  };
}
