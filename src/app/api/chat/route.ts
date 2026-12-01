import crypto from 'crypto';
import eventEmitter from 'events';
import type { Document } from '@langchain/core/documents';
import { AIMessage, BaseMessage, HumanMessage } from '@langchain/core/messages';
import db from '@/lib/db';
import { chats, messages as messagesSchema } from '@/lib/db/schema';
import { and, eq, gt } from 'drizzle-orm';
import { searchHandlers } from '@/lib/search';
import { bindChatEmitterToWriter } from '@/lib/chat/bindChatEmitter';
import {
  parseChatBody,
  type ChatBody,
} from '@/lib/chat/chatBodySchema';
import { imagesForFocus } from '@/lib/chat/attachedImages';
import { runWithTurnImages } from '@/lib/chat/turnImages';
import {
  loadConfiguredChatModel,
  NoopEmbeddings,
} from '@/lib/models/configuredChatModel';
import {
  documentRootAbs,
  resolveDocument,
} from '@/lib/documents/catalog';
import { resolveBoundDocument } from '@/lib/documents/resolveBoundDocument';
import {
  runWithDocumentTurn,
  type DocumentTurnContext,
} from '@/lib/search/shared/runtime/documentTurnContext';
import { runWithWritingTurn } from '@/lib/search/shared/runtime/writingTurnContext';
import { formatKnowledgePins, parseKnowledgePins } from '@/lib/knowledge/library';
import { isKnowledgeFocusMode } from '@/lib/agents';
import { loadWritingTurnContext } from '@/lib/search/shared/runtime/loadWritingTurnContext';
import {
  resolveBoundWcms,
  wcmsBindPatchForExistingChat,
} from '@/lib/html/resolveBoundWcms';
import { resolveAgentHtmlSnapshot } from '@/lib/html/agentHtmlSnapshot';
import { allowedAssetOrigin } from '@/lib/html/allowedAssetOrigin';
import { loadWcmsPage } from '@/lib/html/wcmsContent';
import { runWithHtmlAgentTurn } from '@/lib/search/shared/runtime/htmlAgentTurnContext';
import { inlineHtmlAssets } from '@/lib/html/inlineHtmlAssets';
import { toTinyMceBodyFragment } from '@/lib/html/tinyMceFragment';
import { parseItmsOrigin } from '@/lib/html/wcmsQuery';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Body = ChatBody;
type Message = Body['message'];

export type RatingItem = { count: number; value: string };
export type FreeTextItem = { answer: string };

export type Group = RatingItem[] | FreeTextItem[];

export type Survey = Record<string, Group>;

export type RatingsOnly = Record<string, RatingItem[]>;
export type FreeTextOnly = Record<string, FreeTextItem[]>;

const safeValidateBody = parseChatBody;

function unavailableDocumentEmitter() {
  const emitter = new eventEmitter();
  queueMicrotask(() => {
    emitter.emit(
      'data',
      JSON.stringify({
        type: 'response',
        data: 'This document is currently unavailable.',
      }),
    );
    emitter.emit('end');
  });
  return emitter;
}

const handleHistorySave = async (
  message: Message,
  humanMessageId: string,
  focusMode: string,
  userId: string,
  documentId?: string | null,
  wcmsContentId?: number | null,
  wcmsPageIndex?: number | null,
  wcmsLang?: string | null,
  knowledgeFolder?: string | string[] | null,
) => {
  const chat = await db.query.chats.findFirst({
    where: eq(chats.id, message.chatId),
  });

  if (!chat) {
    await db
      .insert(chats)
      .values({
        id: message.chatId,
        title: message.content.trim() || 'Image',
        userId: userId,
        createdAt: new Date().toString(),
        focusMode: focusMode,
        documentId: documentId ?? null,
        wcmsContentId: wcmsContentId ?? null,
        wcmsPageIndex: wcmsPageIndex ?? null,
        wcmsLang: wcmsLang ?? null,
        knowledgeFolder: isKnowledgeFocusMode(focusMode)
          ? formatKnowledgePins(parseKnowledgePins(knowledgeFolder)) || null
          : null,
        files: [],
      })
      .execute();
  } else {
    const patch = wcmsBindPatchForExistingChat(chat, {
      wcmsContentId: wcmsContentId ?? null,
      wcmsPageIndex: wcmsPageIndex ?? null,
      wcmsLang: wcmsLang ?? null,
    });
    const nextKnowledgeFolder = isKnowledgeFocusMode(focusMode)
      ? formatKnowledgePins(parseKnowledgePins(knowledgeFolder)) || null
      : undefined;
    const nextTitle =
      !chat.title || chat.title === 'New chat'
        ? message.content.trim() || 'Image'
        : undefined;
    if (patch || nextKnowledgeFolder !== undefined || nextTitle) {
      await db
        .update(chats)
        .set({
          ...(patch
            ? {
                wcmsContentId: patch.wcmsContentId,
                wcmsPageIndex: patch.wcmsPageIndex,
                wcmsLang: patch.wcmsLang,
                focusMode,
              }
            : {}),
          ...(nextKnowledgeFolder !== undefined
            ? { knowledgeFolder: nextKnowledgeFolder }
            : {}),
          ...(nextTitle ? { title: nextTitle } : {}),
        })
        .where(eq(chats.id, message.chatId));
    }
  }

  const messageExists = await db.query.messages.findFirst({
    where: eq(messagesSchema.messageId, humanMessageId),
  });

  if (!messageExists) {
    await db
      .insert(messagesSchema)
      .values({
        content: message.content,
        chatId: message.chatId,
        userId: userId,
        messageId: humanMessageId,
        role: 'user',
        createdAt: new Date().toString(),
      })
      .execute();
  } else {
    await db
      .delete(messagesSchema)
      .where(
        and(
          gt(messagesSchema.id, messageExists.id),
          eq(messagesSchema.chatId, message.chatId),
        ),
      )
      .execute();
  }
};

export const POST = async (req: Request) => {
  try {
    // Get userId from middleware (verified from token)
    const userId = req.headers.get('x-user-id');

    if (!userId) {
      return Response.json(
        { message: 'Unauthorized - Authentication required' },
        { status: 401 },
      );
    }

    let reqBody: Body;
    try {
      reqBody = (await req.json()) as Body;
    } catch (e) {
      return Response.json(
        { message: 'Invalid request body' },
        { status: 400 },
      );
    }

    const parseBody = safeValidateBody(reqBody);
    if (!parseBody.success) {
      return Response.json(
        { message: 'Invalid request body', error: parseBody.error },
        { status: 400 },
      );
    }

    const body = parseBody.data as Body;
    const { message } = body;

    const turnImages = imagesForFocus(body.focusMode, body.images);
    if (message.content.trim() === '' && turnImages.length === 0) {
      return Response.json(
        {
          message: 'Please provide a message to process',
        },
        { status: 400 },
      );
    }

    const llm = loadConfiguredChatModel();
    const embedding = new NoopEmbeddings();

    const humanMessageId =
      message.messageId ?? crypto.randomBytes(7).toString('hex');
    // Frontend live turns use 'human'; reloaded chats may use 'user'.
    const history: BaseMessage[] = body.history.map((msg) => {
      const role = (msg[0] || '').toLowerCase();
      if (role === 'human' || role === 'user') {
        return new HumanMessage({
          content: msg[1],
        });
      }
      return new AIMessage({
        content: msg[1],
      });
    });

    const handler = searchHandlers[body.focusMode];

    if (!handler) {
      return Response.json(
        {
          message: 'Invalid focus mode',
        },
        { status: 400 },
      );
    }

    const existingChat = await db.query.chats.findFirst({
      where: eq(chats.id, message.chatId),
    });
    const bound = resolveBoundDocument({
      focusMode: body.focusMode,
      chatExists: Boolean(existingChat),
      existingDocumentId: existingChat?.documentId,
      bodyDocumentId: body.documentId,
    });
    if (bound.status === 'error') {
      return Response.json({ message: bound.message }, { status: 400 });
    }

    let documentTurn: DocumentTurnContext | undefined;
    if (bound.status === 'ok') {
      const slot = resolveDocument(bound.documentId);
      if (!slot) {
        if (!existingChat) {
          return Response.json(
            { message: 'Unknown or unavailable document' },
            { status: 400 },
          );
        }
      } else {
        documentTurn = {
          id: slot.id,
          title: slot.title,
          rootAbs: documentRootAbs(slot),
        };
      }
    }

    const runSearch = () =>
      runWithTurnImages(turnImages, () =>
        handler.searchAndAnswer(
          message.content,
          history,
          llm,
          embedding,
          body.optimizationMode,
          [],
          body.systemInstructions as string,
          req.signal,
          body.sfcExactMatch,
          body.sfcTrainingRelated,
          req,
        ),
      );

    const wcmsBound = resolveBoundWcms({
      focusMode: body.focusMode,
      chatExists: Boolean(existingChat),
      existingWcmsContentId: existingChat?.wcmsContentId,
      existingWcmsPageIndex: existingChat?.wcmsPageIndex,
      existingWcmsLang: existingChat?.wcmsLang,
      bodyWcmsContentId: body.wcmsContentId,
      bodyWcmsPageIndex: body.wcmsPageIndex,
      bodyWcmsLang: body.wcmsLang,
    });

    let stream;
    if (bound.status === 'ok' && !documentTurn) {
      stream = unavailableDocumentEmitter();
    } else if (documentTurn) {
      stream = await runWithDocumentTurn(documentTurn, runSearch);
    } else if (isKnowledgeFocusMode(body.focusMode)) {
      const writingTurn = await loadWritingTurnContext({
        userId,
        chatId: body.message.chatId,
        text: body.message.content,
        selectedFolder: body.knowledgeFolder,
        documentId: body.documentId,
      });
      stream = await runWithWritingTurn(writingTurn, runSearch);
    } else if (body.focusMode === 'agentHtml') {
      const bind =
        wcmsBound.status === 'ok'
          ? {
              wcmsContentId: wcmsBound.wcmsContentId,
              pageIndex: wcmsBound.pageIndex,
              lang: wcmsBound.lang,
            }
          : null;
      let titleEn: string | undefined;
      let pageHtml: string | null = null;
      if (bind) {
        try {
          const loaded = await loadWcmsPage(bind);
          if (loaded.ok) {
            pageHtml = loaded.html;
            titleEn = loaded.titleEn;
          }
        } catch {
          /* itmsdb down: the turn keeps the canvas html, or stays empty */
        }
      }
      const snapshot = resolveAgentHtmlSnapshot({
        html: body.html,
        htmlReady: body.htmlReady,
        pageHtml,
      });
      const fileBase = allowedAssetOrigin(
        parseItmsOrigin(body.itmsOrigin) || body.itmsOrigin,
      );
      const html = toTinyMceBodyFragment(
        await inlineHtmlAssets(snapshot.html, {
          baseHref: fileBase,
          allowedOrigin: fileBase,
        }),
      );
      stream = await runWithHtmlAgentTurn(
        {
          userId,
          bind,
          html,
          titleEn,
          fileBaseHref: fileBase,
          userMessage: message.content,
        },
        runSearch,
      );
    } else {
      stream = await runSearch();
    }

    const responseStream = new TransformStream();
    const writer = responseStream.writable.getWriter();
    const encoder = new TextEncoder();

    bindChatEmitterToWriter({
      stream,
      writer,
      encoder,
      signal: req.signal,
      chatId: message.chatId,
      userId,
      persistAssistant: ({ content, messageId }) =>
        db
          .insert(messagesSchema)
          .values({
            content,
            chatId: message.chatId,
            userId,
            messageId,
            role: 'assistant',
            createdAt: new Date().toString(),
          })
          .execute(),
      persistSources: ({ sources, messageId }) =>
        db
          .insert(messagesSchema)
          .values({
            chatId: message.chatId,
            userId,
            messageId,
            role: 'source',
            sources: sources as Document[],
            createdAt: new Date().toString(),
          })
          .execute(),
    });
    handleHistorySave(
      message,
      humanMessageId,
      body.focusMode,
      userId,
      bound.status === 'ok' ? bound.documentId : null,
      wcmsBound.status === 'ok' ? wcmsBound.wcmsContentId : null,
      wcmsBound.status === 'ok' ? wcmsBound.pageIndex : null,
      wcmsBound.status === 'ok' ? wcmsBound.lang : null,
      body.knowledgeFolder,
    );

    return new Response(responseStream.readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        Connection: 'keep-alive',
        'Cache-Control': 'no-cache, no-transform',
      },
    });
  } catch (err) {
    console.error('An error occurred while processing chat request:', err);
    return Response.json(
      { message: 'An error occurred while processing chat request' },
      { status: 500 },
    );
  }
};
