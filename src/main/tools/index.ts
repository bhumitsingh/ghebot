import { fileTools } from './files';
import { runCommandTool } from './shell';
import type { AgentTool } from './types';
import { webFetchTool } from './web';

export const ALL_TOOLS: AgentTool[] = [...fileTools, runCommandTool, webFetchTool];
