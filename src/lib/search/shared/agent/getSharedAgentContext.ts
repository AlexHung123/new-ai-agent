import {
  getMaxActiveAgents,
  getPiSessionConnectionString,
} from '../config/ragflowConfig';
import { RAG_BM25_SYSTEM_PROMPT } from '../prompts/ragBm25SystemPrompt';
import { RAG_BM25_SYSTEM_PROMPT_TRAINING_GUIDE } from '../prompts/ragBm25SystemPromptTrainingGuide';
import { RAG_SURVEY_SYSTEM_PROMPT } from '../prompts/ragSurveySystemPrompt';
import { RAG_SURVEY_CHAT_SYSTEM_PROMPT } from '../prompts/ragSurveyChatSystemPrompt';
import { WRITING_AGENT_SYSTEM_PROMPT } from '../prompts/writingAgentSystemPrompt';
import { DOCUMENT_AGENT_SYSTEM_PROMPT } from '../prompts/documentAgentSystemPrompt';
import { getDocumentTurnContext } from '../runtime/documentTurnContext';
import { createAgentFsTools } from '../tools/fs/fsTools';
import { createDochubTools } from '../tools/dochubTools';
import { createPiRuntime } from '../runtime/createPiRuntime';
import { createPgAgentTranscriptStoreFromUrl } from '../runtime/agentTranscriptStore';
import { createPgPiSessionStoreFromUrl } from '../runtime/piSessionStore';
import { createEsBm25SearchTool } from '../tools/esBm25Tool';
import { createGuideSearchTool } from '../tools/guideSearchTool';
import { createSurveySearchTools } from '../tools/surveySearchTool';
import {
  createHtmlGetTool,
  createHtmlSetTool,
} from '../tools/htmlDocumentTool';
import { createReadSkillTool } from '../tools/readSkillTool';
import { createPosterSaveTool } from '../tools/posterSaveTool';
import { createStudioArtifactTool } from '../tools/studioArtifactTool';
import { HTML_AGENT_SYSTEM_PROMPT } from '../prompts/htmlAgentSystemPrompt';
import {
  createPiAgentSessionManager,
  type NamedTool,
  type PiAgentSessionManager,
  type PiTemplate,
} from './piAgentSessionManager';

const DEFAULT_TEMPLATE_ID = 'rag-base-template';
const AGENT_ID_PREFIX = 'rag-chat-agent';

function initSharedAgentDependencies() {
  const esBm25SearchTool = createEsBm25SearchTool();
  const guideSearchTool = createGuideSearchTool();
  const surveySearchTools = createSurveySearchTools();
  const htmlGetTool = createHtmlGetTool();
  const htmlSetTool = createHtmlSetTool();
  const readSkillTool = createReadSkillTool();
  const posterSaveTool = createPosterSaveTool();
  const studioArtifactTool = createStudioArtifactTool();
  const fsTools = createAgentFsTools({
    isAdmin: true,
    getProjectRootAbs: () => getDocumentTurnContext()?.rootAbs,
  });
  const dochubTools = createDochubTools();

  const tools: Record<string, NamedTool> = {
    [esBm25SearchTool.name]: esBm25SearchTool,
    [guideSearchTool.name]: guideSearchTool,
  };
  for (const tool of surveySearchTools) {
    tools[tool.name] = tool;
  }
  for (const tool of fsTools) {
    tools[tool.name] = tool;
  }
  for (const tool of dochubTools) {
    tools[tool.name] = tool;
  }
  tools[htmlGetTool.name] = htmlGetTool;
  tools[htmlSetTool.name] = htmlSetTool;
  tools[readSkillTool.name] = readSkillTool;
  tools[posterSaveTool.name] = posterSaveTool;
  tools[studioArtifactTool.name] = studioArtifactTool;

  const templates: Record<string, PiTemplate> = {
    [DEFAULT_TEMPLATE_ID]: {
      id: DEFAULT_TEMPLATE_ID,
      systemPrompt: RAG_BM25_SYSTEM_PROMPT,
      tools: [],
    },
    'rag-training-guide-template': {
      id: 'rag-training-guide-template',
      systemPrompt: RAG_BM25_SYSTEM_PROMPT_TRAINING_GUIDE,
      tools: [],
    },
    'rag-survey-template': {
      id: 'rag-survey-template',
      systemPrompt: RAG_SURVEY_SYSTEM_PROMPT,
      tools: surveySearchTools.map((t) => t.name),
    },
    'rag-survey-chat-template': {
      id: 'rag-survey-chat-template',
      systemPrompt: RAG_SURVEY_CHAT_SYSTEM_PROMPT,
      tools: [],
    },
    'writing-agent-template': {
      id: 'writing-agent-template',
      systemPrompt: WRITING_AGENT_SYSTEM_PROMPT,
      tools: ['search', 'read', 'list', 'read_skill', 'poster_save'],
    },
    'document-agent-template': {
      id: 'document-agent-template',
      systemPrompt: DOCUMENT_AGENT_SYSTEM_PROMPT,
      tools: ['fs_ls', 'fs_read', 'fs_grep', 'fs_find'],
    },
    'html-agent-template': {
      id: 'html-agent-template',
      systemPrompt: HTML_AGENT_SYSTEM_PROMPT,
      tools: ['html_get', 'html_set'],
    },
  };

  const runtime = createPiRuntime({ templates, tools });
  const connectionString = getPiSessionConnectionString();
  const store = createPgPiSessionStoreFromUrl(connectionString);
  const transcript = createPgAgentTranscriptStoreFromUrl(connectionString);

  const manager = createPiAgentSessionManager({
    defaultAgentId: `${AGENT_ID_PREFIX}-default`,
    maxActiveAgents: getMaxActiveAgents(),
    store,
    transcript,
    templates,
    tools,
    defaultTemplateId: DEFAULT_TEMPLATE_ID,
    createAgent: runtime.createAgent,
  });

  return { manager };
}

export type SharedAgentContext = {
  manager: PiAgentSessionManager;
};

declare global {
  // eslint-disable-next-line no-var
  var __sharedAgentContext: SharedAgentContext | undefined;
  // eslint-disable-next-line no-var
  var __sharedAgentContextRev: number | undefined;
}

/** Bump when session-manager behavior changes so Next.js HMR rebuilds the pool. */
const SHARED_AGENT_CONTEXT_REV = 22;

export function getSharedAgentContext(): SharedAgentContext {
  if (
    !globalThis.__sharedAgentContext ||
    globalThis.__sharedAgentContextRev !== SHARED_AGENT_CONTEXT_REV
  ) {
    globalThis.__sharedAgentContext = initSharedAgentDependencies();
    globalThis.__sharedAgentContextRev = SHARED_AGENT_CONTEXT_REV;
  }
  return globalThis.__sharedAgentContext;
}
