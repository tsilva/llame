"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Conversation, ConversationMeta, ModelSelection, StorageErrorState, StorageStats } from "@/types";
import { DEFAULT_MODEL, getModelSelection } from "@/lib/constants";
import * as storage from "@/lib/storage";
import { captureTelemetryError } from "@/lib/telemetry";

export type StorageWarning = "none" | "warning" | "critical";

function createConversationRecord(model?: string | ModelSelection): Conversation {
  const selection = typeof model === "string"
    ? getModelSelection(model)
    : model ?? getModelSelection(DEFAULT_MODEL);

  return {
    id: crypto.randomUUID(),
    title: "New chat",
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    modelId: selection.id,
    modelRevision: selection.revision ?? null,
    modelSupportsImages: selection.supportsImages ?? null,
    recommendedDevice: selection.recommendedDevice,
    supportTier: selection.supportTier,
    modelInteractionMode: selection.interactionMode ?? null,
    modelChatFormat: selection.chatFormat ?? null,
  };
}

function getConversationSelection(conversation: Conversation | null): ModelSelection {
  if (!conversation) {
    return getModelSelection(DEFAULT_MODEL);
  }

  return getModelSelection(conversation.modelId, {
    revision: conversation.modelRevision ?? null,
    supportsImages: conversation.modelSupportsImages ?? null,
    recommendedDevice: conversation.recommendedDevice,
    supportTier: conversation.supportTier,
    interactionMode: conversation.modelInteractionMode ?? null,
    chatFormat: conversation.modelChatFormat ?? null,
  });
}

function sortByUpdatedAt(conversations: ConversationMeta[]) {
  return [...conversations].sort((left, right) => right.updatedAt - left.updatedAt);
}

function isEmptyDraftMeta(conversation: ConversationMeta) {
  return conversation.messageCount === 0;
}

function isEmptyDraftConversation(conversation: Conversation | null) {
  return conversation?.messages.length === 0;
}

function applyModelSelection(
  conversation: Conversation,
  model?: string | ModelSelection,
): Conversation {
  const selection = typeof model === "string"
    ? getModelSelection(model)
    : model ?? getConversationSelection(conversation);

  return {
    ...conversation,
    updatedAt: Date.now(),
    modelId: selection.id,
    modelRevision: selection.revision ?? null,
    modelSupportsImages: selection.supportsImages ?? null,
    recommendedDevice: selection.recommendedDevice,
    supportTier: selection.supportTier,
    modelInteractionMode: selection.interactionMode ?? null,
    modelChatFormat: selection.chatFormat ?? null,
  };
}

export function useStorage() {
  const [index, setIndex] = useState<ConversationMeta[]>([]);
  const [activeConversation, setActiveConvState] = useState<Conversation | null>(null);
  const [activeConversationId, setActiveIdState] = useState<string | null>(null);
  const [storageStats, setStorageStats] = useState<StorageStats>({
    usedBytes: 0,
    quotaBytes: 50 * 1024 * 1024,
    conversationCount: 0,
  });
  const [storageError, setStorageError] = useState<StorageErrorState | null>(null);
  const [recentlyDeleted, setRecentlyDeleted] = useState<Conversation[]>([]);
  const replacements = useRef(new Map<string, string>());
  const expiryTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const timers = expiryTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  const [ready, setReady] = useState(false);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingConvRef = useRef<Conversation | null>(null);
  const indexRef = useRef<ConversationMeta[]>([]);
  const activeConversationIdRef = useRef<string | null>(null);

  useEffect(() => {
    indexRef.current = index;
  }, [index]);

  useEffect(() => {
    activeConversationIdRef.current = activeConversationId;
  }, [activeConversationId]);

  const refreshStats = useCallback(async (idx: ConversationMeta[]) => {
    setStorageStats(await storage.getStorageStats(idx));
  }, []);

  const reportStorageError = useCallback((error: StorageErrorState, context: Record<string, string | number | boolean | null | undefined> = {}) => {
    setStorageError(error);
    captureTelemetryError("storage_error", {
      ...context,
      storage_code: error.code,
    });
  }, []);

  const persistConversation = useCallback(async (conversation: Conversation) => {
    try {
      const meta = await storage.saveConversation(conversation);
      setIndex((current) => {
        const next = current.filter((item) => item.id !== conversation.id);
        next.push(meta);
        indexRef.current = next;
        return next;
      });
      await refreshStats(indexRef.current);
      setStorageError((current) => (
        current?.code === "WRITE_FAILED" || current?.code === "QUOTA_EXCEEDED"
          ? null
          : current
      ));
      return true;
    } catch (error) {
      reportStorageError(error as StorageErrorState);
      return false;
    }
  }, [refreshStats, reportStorageError]);

  const flushPendingSave = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }

    if (pendingConvRef.current) {
      const conversation = pendingConvRef.current;
      pendingConvRef.current = null;
      await persistConversation(conversation);
    }
  }, [persistConversation]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;

    void (async () => {
      const migrationError = await storage.migrateLegacyStorage();
      if (cancelled) return;

      if (migrationError) {
        reportStorageError(migrationError);
      }

      try {
        const nextIndex = await storage.listConversationMeta();
        if (cancelled) return;

        const persistedActiveId = storage.getPersistedActiveConversationId();
        const emptyDrafts = sortByUpdatedAt(nextIndex.filter(isEmptyDraftMeta));
        const draftIdToKeep = emptyDrafts.length > 1
          ? (
              persistedActiveId && emptyDrafts.some((item) => item.id === persistedActiveId)
                ? persistedActiveId
                : emptyDrafts[0]?.id ?? null
            )
          : null;
        const duplicateDraftIds = draftIdToKeep
          ? emptyDrafts
            .filter((item) => item.id !== draftIdToKeep)
            .map((item) => item.id)
          : [];
        const duplicateDraftIdSet = new Set(duplicateDraftIds);

        if (duplicateDraftIds.length > 0) {
          await storage.deleteConversations(duplicateDraftIds);
          if (cancelled) return;
        }

        const dedupedIndex = duplicateDraftIds.length > 0
          ? nextIndex.filter((item) => !duplicateDraftIdSet.has(item.id))
          : nextIndex;

        setIndex(dedupedIndex);
        indexRef.current = dedupedIndex;
        await refreshStats(dedupedIndex);

        const initialActiveId = persistedActiveId && dedupedIndex.some((item) => item.id === persistedActiveId)
          ? persistedActiveId
          : sortByUpdatedAt(dedupedIndex)[0]?.id ?? null;

        if (initialActiveId) {
          const conversation = await storage.loadConversation(initialActiveId);
          if (cancelled) return;

          setActiveIdState(initialActiveId);
          setActiveConvState(conversation);
          storage.setPersistedActiveConversationId(initialActiveId);
        }

        setReady(true);
      } catch (error) {
        if (cancelled) return;
        reportStorageError(error as StorageErrorState);
        setReady(true);
      }
    })();

    return () => {
      cancelled = true;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      void flushPendingSave();
    };
  }, [flushPendingSave, refreshStats, reportStorageError]);

  const setActiveConversation = useCallback((id: string) => {
    void (async () => {
      await flushPendingSave();

      try {
        const conversation = await storage.loadConversation(id);
        if (!conversation) return;
        setActiveIdState(id);
        setActiveConvState(conversation);
        storage.setPersistedActiveConversationId(id);
      } catch (error) {
        reportStorageError(error as StorageErrorState);
      }
    })();
  }, [flushPendingSave, reportStorageError]);

  const createConversation = useCallback((model?: string | ModelSelection): Conversation => {
    const activeDraft = isEmptyDraftConversation(activeConversation) ? activeConversation : null;
    const draftIdsToDelete = indexRef.current
      .filter((item) => isEmptyDraftMeta(item) && item.id !== activeDraft?.id)
      .map((item) => item.id);
    const draftIdsToDeleteSet = new Set(draftIdsToDelete);
    const nextBaseIndex = draftIdsToDelete.length > 0
      ? indexRef.current.filter((item) => !draftIdsToDeleteSet.has(item.id))
      : indexRef.current;

    if (draftIdsToDelete.length > 0) {
      setIndex(nextBaseIndex);
      indexRef.current = nextBaseIndex;
      void refreshStats(nextBaseIndex);
      void storage.deleteConversations(draftIdsToDelete).catch((error) => {
        reportStorageError(error as StorageErrorState);
      });
    }

    if (activeDraft) {
      const nextConversation = applyModelSelection(activeDraft, model);
      const meta = storage.buildMeta(nextConversation);
      const nextIndex = nextBaseIndex.filter((item) => item.id !== nextConversation.id);
      nextIndex.push(meta);

      setIndex(nextIndex);
      indexRef.current = nextIndex;
      setActiveIdState(nextConversation.id);
      setActiveConvState(nextConversation);
      storage.setPersistedActiveConversationId(nextConversation.id);
      void refreshStats(nextIndex);
      void persistConversation(nextConversation);

      return nextConversation;
    }

    const conversation = createConversationRecord(model ?? getConversationSelection(activeConversation));
    const meta = storage.buildMeta(conversation);
    const nextIndex = nextBaseIndex.filter((item) => item.id !== conversation.id);
    nextIndex.push(meta);

    setIndex(nextIndex);
    indexRef.current = nextIndex;
    setActiveIdState(conversation.id);
    setActiveConvState(conversation);
    storage.setPersistedActiveConversationId(conversation.id);
    void refreshStats(nextIndex);
    void persistConversation(conversation);

    return conversation;
  }, [activeConversation, persistConversation, refreshStats, reportStorageError]);

  const updateConversation = useCallback((conversation: Conversation) => {
    setActiveConvState(conversation);
    pendingConvRef.current = conversation;

    const meta = storage.buildMeta(conversation);
    setIndex((current) => {
      const next = current.filter((item) => item.id !== conversation.id);
      next.push(meta);
      indexRef.current = next;
      return next;
    });
    storage.setPersistedActiveConversationId(conversation.id);

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      if (pendingConvRef.current) {
        const pendingConversation = pendingConvRef.current;
        pendingConvRef.current = null;
        void persistConversation(pendingConversation);
      }
    }, 300);
  }, [persistConversation]);

  const forgetDeleted = useCallback((id: string) => {
    clearTimeout(expiryTimers.current.get(id));
    expiryTimers.current.delete(id);
    replacements.current.delete(id);
    setRecentlyDeleted(items => items.filter(item => item.id !== id));
  }, []);

  const undoDelete = useCallback(async (id: string, reopen = true) => {
    const conversation = recentlyDeleted.find(item => item.id === id);
    if (!conversation) return;
    const replacement = replacements.current.get(id);
    await flushPendingSave();
    const restored = await persistConversation(conversation);
    if (!restored) return;
    forgetDeleted(id);
    if (reopen && replacement && replacement === activeConversationIdRef.current && isEmptyDraftConversation(activeConversation)) {
      setIndex(items => items.filter(item => item.id !== replacement));
      void storage.deleteConversation(replacement).catch(error => reportStorageError(error as StorageErrorState));
      setActiveConvState(conversation);
      setActiveIdState(id);
      storage.setPersistedActiveConversationId(id);
    }
  }, [recentlyDeleted, forgetDeleted, flushPendingSave, persistConversation, activeConversation, reportStorageError]);

  const deleteConversation = useCallback(async (id: string) => {
    let snapshot = pendingConvRef.current?.id === id ? pendingConvRef.current :
      activeConversation?.id === id ? activeConversation : null;
    if (!snapshot) {
      try {
        snapshot = await storage.loadConversation(id);
      } catch (error) {
        reportStorageError(error as StorageErrorState);
        return;
      }
    }
    if (!snapshot) return;
    const isActiveConversation = activeConversationIdRef.current === id;
    const deleted = snapshot;
    setRecentlyDeleted(items => [...items, deleted]);
    expiryTimers.current.set(id, setTimeout(() => forgetDeleted(id), 10000));

    if (pendingConvRef.current?.id === id) {
      pendingConvRef.current = null;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    }

    const nextIndex = indexRef.current.filter((item) => item.id !== id);

    if (isActiveConversation) {
      const draftIdsToDelete = nextIndex
        .filter(isEmptyDraftMeta)
        .map((item) => item.id);
      const draftIdsToDeleteSet = new Set(draftIdsToDelete);
      const nextIndexWithoutDrafts = draftIdsToDelete.length > 0
        ? nextIndex.filter((item) => !draftIdsToDeleteSet.has(item.id))
        : nextIndex;
      const replacementConversation = createConversationRecord(getConversationSelection(activeConversation));
      replacements.current.set(id, replacementConversation.id);
      nextIndexWithoutDrafts.push(storage.buildMeta(replacementConversation));
      setActiveIdState(replacementConversation.id);
      setActiveConvState(replacementConversation);
      storage.setPersistedActiveConversationId(replacementConversation.id);
      void persistConversation(replacementConversation);
      setIndex(nextIndexWithoutDrafts);
      indexRef.current = nextIndexWithoutDrafts;
      void refreshStats(nextIndexWithoutDrafts);

      void storage.deleteConversations([id, ...draftIdsToDelete]).catch((error) => {
        reportStorageError(error as StorageErrorState);
      });
      return;
    }

    setIndex(nextIndex);
    indexRef.current = nextIndex;
    void refreshStats(nextIndex);

    void storage.deleteConversation(id).catch((error) => {
      reportStorageError(error as StorageErrorState);
    });
  }, [activeConversation, persistConversation, refreshStats, reportStorageError, forgetDeleted]);

  const clearOldChats = useCallback(async () => {
    const activeId = activeConversationIdRef.current;
    const idsToDelete = indexRef.current
      .filter((item) => item.id !== activeId)
      .map((item) => item.id);

    try {
      await flushPendingSave();
      await storage.deleteConversations(idsToDelete);
      const nextIndex = indexRef.current.filter((item) => item.id === activeId);
      setIndex(nextIndex);
      indexRef.current = nextIndex;
      await refreshStats(nextIndex);
      setStorageError(null);
    } catch (error) {
      reportStorageError(error as StorageErrorState);
    }
  }, [flushPendingSave, refreshStats, reportStorageError]);

  const clearAllChats = useCallback(async (): Promise<string> => {
    try {
      await flushPendingSave();
      await storage.clearAllConversations();
      expiryTimers.current.forEach(clearTimeout);
      expiryTimers.current.clear();
      replacements.current.clear();
      setRecentlyDeleted([]);
      const newConversation = createConversationRecord(getConversationSelection(activeConversation));
      await storage.saveConversation(newConversation);
      const nextIndex = [storage.buildMeta(newConversation)];
      setIndex(nextIndex);
      indexRef.current = nextIndex;
      setActiveIdState(newConversation.id);
      setActiveConvState(newConversation);
      storage.setPersistedActiveConversationId(newConversation.id);
      await refreshStats(nextIndex);
      return newConversation.id;
    } catch (error) {
      reportStorageError(error as StorageErrorState);
      return activeConversationIdRef.current ?? "";
    }
  }, [activeConversation, flushPendingSave, refreshStats, reportStorageError]);

  const dismissStorageError = useCallback(() => {
    setStorageError(null);
  }, []);

  const usageRatio = storageStats.quotaBytes > 0
    ? storageStats.usedBytes / storageStats.quotaBytes
    : 0;
  const storageWarning: StorageWarning =
    usageRatio > 0.95
      ? "critical"
      : usageRatio > 0.8
        ? "warning"
        : "none";

  return {
    index,
    activeConversation,
    activeConversationId,
    setActiveConversation,
    createConversation,
    updateConversation,
    deleteConversation,
    recentlyDeleted,
    undoDelete,
    refreshStorageStats: () => void refreshStats(indexRef.current),
    clearOldChats,
    clearAllChats,
    storageStats,
    storageWarning,
    storageError,
    dismissStorageError,
    flushPendingSave,
    ready,
  };
}
