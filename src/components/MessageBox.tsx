'use client';

import React, { memo, useMemo, useState } from 'react';
import Markdown, { MarkdownToJSX } from 'markdown-to-jsx';
import Copy from './MessageActions/Copy';
import Rewrite from './MessageActions/Rewrite';
import MessageSources from './MessageSources';
import ThinkBox from './ThinkBox';
import AgentProcessPanel from './AgentProcessPanel';
import ProcessingStatus from './ProcessingStatus';
import { HtmlPageEmbed } from './HtmlPageEmbed';
import { useRightPanel } from './RightPanelContext';
import { useChat, Section } from '@/lib/hooks/useChat';
import { findDisplayFocusMode, isKnowledgeFocusMode } from '@/lib/agents';
import { parseHtmlPageIds } from '@/lib/html/pageLink';
import { ImagePreview } from './AttachImageControls';
import CitationPill from './CitationPill';
import CitationPassageDialog from './CitationPassageDialog';
import SuggestedQuestions from './SuggestedQuestions';
import SaveToNote from './SaveToNote';
import {
  injectCitationMarkup,
  resolveCitations,
  type CitationRef,
} from '@/lib/chat/citations';
import { parseKnowledgePins } from '@/lib/knowledge/library';

const ThinkTagProcessor = ({
  children,
  thinkingEnded,
}: {
  children: React.ReactNode;
  thinkingEnded: boolean;
}) => {
  return (
    <ThinkBox content={children as string} thinkingEnded={thinkingEnded} />
  );
};

function formatMessageTime(value: Date | string | undefined): string {
  if (!value) return '';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

const MemoizedMessageContent = memo(
  ({
    content,
    thinkingEnded,
    onOpenCitation,
  }: {
    content: string;
    thinkingEnded: boolean;
    onOpenCitation?: (n: number) => void;
  }) => {
    const markdownOverrides: MarkdownToJSX.Options = {
      overrides: {
        think: {
          component: ThinkTagProcessor,
          props: {
            thinkingEnded: thinkingEnded,
          },
        },
        citation: {
          component: CitationPill,
          props: {
            onOpen: onOpenCitation,
          },
        },
      },
    };

    return (
      <Markdown
        className="content markdown"
        options={markdownOverrides}
      >
        {injectCitationMarkup(content)}
      </Markdown>
    );
  },
  (prevProps, nextProps) => {
    return (
      prevProps.content === nextProps.content &&
      prevProps.thinkingEnded === nextProps.thinkingEnded &&
      prevProps.onOpenCitation === nextProps.onOpenCitation
    );
  },
);

MemoizedMessageContent.displayName = 'MemoizedMessageContent';

const MessageBox = memo(
  ({
    section,
    isLast,
    loading,
    rewrite,
  }: {
    section: Section;
    sectionIndex: number;
    isLast: boolean;
    loading: boolean;
    rewrite: (messageId: string) => void;
  }) => {
    const parsedMessage = section.parsedAssistantMessage || '';
    const thinkingEnded = section.thinkingEnded;
    const { agentProcess, focusMode, knowledgeFolder, sendMessage } = useChat();
    const { openHtmlPage } = useRightPanel();
    const htmlPageIds = parseHtmlPageIds(parsedMessage);
    const timestamp = formatMessageTime(section.userMessage.createdAt);
    const hideRewrite = findDisplayFocusMode(focusMode)?.kind === 'tool';
    const pins = useMemo(
      () => parseKnowledgePins(knowledgeFolder),
      [knowledgeFolder],
    );
    const citations = useMemo(
      () =>
        resolveCitations(
          parsedMessage,
          section.sourceMessage?.sources || [],
          pins,
        ),
      [parsedMessage, section.sourceMessage, pins],
    );
    const [openCitation, setOpenCitation] = useState<CitationRef | null>(null);
    const noteContent = (
      section.speechMessage ||
      section.assistantMessage?.content ||
      ''
    ).trim();

    return (
      <div
        className="message-turn"
        data-message-id={section.userMessage.messageId}
      >
        <div className="message user">
          <div className="message-user-wrap">
            <div className="message-bubble">
              {section.userMessage.images?.length ? (
                <div className="message-images">
                  {section.userMessage.images.map((image, index) => (
                    <div
                      key={`${section.userMessage.messageId}-${index}`}
                      className="attached-image"
                    >
                      <ImagePreview
                        src={`data:${image.mimeType};base64,${image.data}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`data:${image.mimeType};base64,${image.data}`}
                          alt=""
                        />
                      </ImagePreview>
                    </div>
                  ))}
                </div>
              ) : null}
              {section.userMessage.content ? (
                <div className="content">{section.userMessage.content}</div>
              ) : null}
            </div>
            {timestamp ? (
              <time
                className="message-time"
                dateTime={
                  section.userMessage.createdAt instanceof Date
                    ? section.userMessage.createdAt.toISOString()
                    : String(section.userMessage.createdAt)
                }
                suppressHydrationWarning
              >
                {timestamp}
              </time>
            ) : null}
          </div>
        </div>

        {(isLast && agentProcess) || section.assistantMessage ? (
          <div className="message assistant">
            <div className="message-body">
              {isLast && agentProcess ? (
                <AgentProcessPanel process={agentProcess} />
              ) : null}

              {section.assistantMessage && (
                <>
                  <MemoizedMessageContent
                    content={parsedMessage}
                    thinkingEnded={thinkingEnded}
                    onOpenCitation={(n) => {
                      const ref = citations.get(n);
                      if (ref) setOpenCitation(ref);
                    }}
                  />
                  {htmlPageIds.map((pageId) =>
                    isKnowledgeFocusMode(focusMode) ? (
                      <button
                        key={pageId}
                        type="button"
                        className="html-page-open"
                        onClick={() => openHtmlPage(pageId)}
                      >
                        Open HTML page
                      </button>
                    ) : (
                      <HtmlPageEmbed key={pageId} pageId={pageId} />
                    ),
                  )}

                  {loading && isLast ? null : (
                    <div className="flex flex-row items-center justify-between w-full text-black dark:text-white py-3 -mx-2">
                      <div className="flex flex-row items-center space-x-1">
                        {hideRewrite ? null : (
                          <Rewrite
                            rewrite={rewrite}
                            messageId={section.assistantMessage.messageId}
                          />
                        )}
                        {section.sourceMessage &&
                          section.sourceMessage.sources.length > 0 && (
                            <MessageSources
                              sources={section.sourceMessage.sources}
                            />
                          )}
                      </div>
                      <div className="flex flex-row items-center space-x-1">
                        <SaveToNote content={noteContent} />
                        <Copy
                          initialMessage={section.assistantMessage.content}
                          section={section}
                        />
                      </div>
                    </div>
                  )}
                  {isLast && !loading && section.suggestions?.length ? (
                    <SuggestedQuestions
                      questions={section.suggestions}
                      onSelect={(question) => sendMessage(question)}
                    />
                  ) : null}
                </>
              )}

              {loading && isLast ? (
                <ProcessingStatus loading={loading} process={agentProcess} />
              ) : null}
            </div>
          </div>
        ) : null}
        {openCitation ? (
          <CitationPassageDialog
            citation={openCitation}
            onClose={() => setOpenCitation(null)}
          />
        ) : null}
      </div>
    );
  },
);

MessageBox.displayName = 'MessageBox';

export default MessageBox;
