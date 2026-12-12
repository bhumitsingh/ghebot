/// <reference types="vite/client" />
import type { AgentApi } from '../shared/api';

declare global {
  interface Window {
    agent: AgentApi;
  }
}
