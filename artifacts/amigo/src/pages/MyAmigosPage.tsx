import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import {
  ArrowLeft,
  Check,
  MessageCircle,
  Send,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  getGetBuddiesQueryKey,
  getGetConversationQueryKey,
  getListConversationsQueryKey,
  useGetBuddies,
  useGetConversation,
  useListConversations,
  useRespondToConnection,
  useSendMessage,
} from "@workspace/api-client-react";

import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  LoadingRows,
  PageTitle,
  PersonCard,
} from "../components/amigo-ui";
import {
  formatApiErrorMessage,
  normalizeBuddiesFeed,
  normalizeConversationDetail,
  normalizeConversationList,
} from "../lib/notifications";

type AmigosTab = "connections" | "received" | "sent" | "chats";

export default function MyAmigosPage() {
  const initialTabParam = new URLSearchParams(window.location.search).get("tab");
  const initialTab: AmigosTab =
    initialTabParam === "received" ||
    initialTabParam === "sent" ||
    initialTabParam === "connections" ||
    initialTabParam === "chats"
      ? initialTabParam
      : "chats";
  const initialPersonId = new URLSearchParams(window.location.search).get("personId") ?? "";

  const [activeTab, setActiveTab] = useState<AmigosTab>(initialTab);
  const [activeChatPersonId, setActiveChatPersonId] = useState(initialPersonId);
  const [chatSearch, setChatSearch] = useState("");
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [messageBody, setMessageBody] = useState("");

  const qc = useQueryClient();
  const buddiesQuery = useGetBuddies({
    query: {
      queryKey: getGetBuddiesQueryKey(),
    },
  });
  const respondMutation = useRespondToConnection();
  const conversationsQuery = useListConversations({
    query: {
      queryKey: getListConversationsQueryKey(),
      refetchInterval: activeTab === "chats" ? 5000 : false,
    },
  });

  const conversations = normalizeConversationList(conversationsQuery.data);
  const selectedChatId =
    activeChatPersonId || conversations[0]?.person?.id || "";

  const conversationQuery = useGetConversation(selectedChatId, {
    query: {
      enabled: activeTab === "chats" && Boolean(selectedChatId),
      queryKey: getGetConversationQueryKey(selectedChatId),
      refetchInterval:
        activeTab === "chats" && Boolean(selectedChatId) ? 2500 : false,
    },
  });
  const sendMessageMutation = useSendMessage();

  const buddiesFeed = normalizeBuddiesFeed(buddiesQuery.data);
  const connections: typeof buddiesFeed.connections = (() => {
    if (buddiesFeed.connections.length > 0) return buddiesFeed.connections;
    if (Array.isArray(buddiesQuery.data)) {
      return buddiesQuery.data as typeof buddiesFeed.connections;
    }
    const dataObj = buddiesQuery.data as unknown as Record<string, unknown> | undefined;
    if (dataObj) {
      for (const k of ["connections", "amigos", "buddies", "friends", "content", "data", "items"]) {
        if (Array.isArray(dataObj[k])) {
          return dataObj[k] as typeof buddiesFeed.connections;
        }
      }
    }
    return [];
  })();
  const incomingRequests = buddiesFeed.requests;
  const outgoingRequests = buddiesFeed.outgoingRequests;

  const unreadTotal = conversations.reduce(
    (sum, item) => sum + (Number(item.unreadCount) || 0),
    0,
  );

  const openChatWith = (personId: string) => {
    setActiveChatPersonId(personId);
    setMobileChatOpen(true);
    setActiveTab("chats");
  };

  const handleRespond = (personId: string, action: "accept" | "ignore") => {
    respondMutation.mutate(
      { personId, data: { action } },
      {
        onSuccess: () => {
          void qc.invalidateQueries({ queryKey: getGetBuddiesQueryKey() });
          void qc.invalidateQueries({
            queryKey: getListConversationsQueryKey(),
          });
        },
      },
    );
  };

  const handleSendMessage = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedChatId || !messageBody.trim()) return;
    sendMessageMutation.mutate(
      {
        data: {
          personId: selectedChatId,
          body: messageBody.trim(),
        },
      },
      {
        onSuccess: () => {
          setMessageBody("");
          void qc.invalidateQueries({
            queryKey: getGetConversationQueryKey(selectedChatId),
          });
          void qc.invalidateQueries({
            queryKey: getListConversationsQueryKey(),
          });
        },
      },
    );
  };

  return (
    <main className="page-shell content-page">
      <PageTitle
        eyebrow="YOUR SOCIAL CIRCLE"
        title="My Amigos"
        description="Manage your connections, buddy requests, and conversations in one place."
        action={
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              title="Chats"
              aria-label="Chats"
              className={`button ${activeTab === "chats" ? "button-dark" : "button-light"}`}
              style={{ padding: "8px 10px" }}
              onClick={() => setActiveTab("chats")}
            >
              <MessageCircle size={16} />
              {unreadTotal > 0 && (
                <span style={{ fontSize: 11, fontWeight: 700, marginLeft: 4 }}>
                  {unreadTotal}
                </span>
              )}
            </button>
            <button
              type="button"
              title={`Requests Received (${incomingRequests.length})`}
              aria-label={`Requests Received (${incomingRequests.length})`}
              className={`button ${activeTab === "received" ? "button-dark" : "button-light"}`}
              style={{ padding: "8px 10px" }}
              onClick={() => setActiveTab("received")}
            >
              <UserCheck size={16} />
              {incomingRequests.length > 0 && (
                <span style={{ fontSize: 11, fontWeight: 700, marginLeft: 4 }}>
                  {incomingRequests.length}
                </span>
              )}
            </button>
            <button
              type="button"
              title={`Requests Sent (${outgoingRequests.length})`}
              aria-label={`Requests Sent (${outgoingRequests.length})`}
              className={`button ${activeTab === "sent" ? "button-dark" : "button-light"}`}
              style={{ padding: "8px 10px" }}
              onClick={() => setActiveTab("sent")}
            >
              <Send size={16} />
              {outgoingRequests.length > 0 && (
                <span style={{ fontSize: 11, fontWeight: 700, marginLeft: 4 }}>
                  {outgoingRequests.length}
                </span>
              )}
            </button>
          </div>
        }
      />

      {/* CONNECTIONS TAB */}
      {activeTab === "connections" && (
        <section className="mt-4">
          {buddiesQuery.isLoading ? (
            <LoadingRows count={3} />
          ) : buddiesQuery.isError ? (
            <div>
              <ErrorState retry={() => void buddiesQuery.refetch()} />
              <p className="subtle" style={{ textAlign: "center", marginTop: 8 }}>
                {formatApiErrorMessage(
                  buddiesQuery.error,
                  "Unable to load connections.",
                )}
              </p>
            </div>
          ) : connections.length ? (
            <div className="people-grid">
              {connections.map((person) => (
                <PersonCard
                  key={person.id}
                  person={person}
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="dark"
                        onClick={() => openChatWith(person.id)}
                      >
                        <MessageCircle size={15} /> Message
                      </Button>
                      <Link
                        href={`/profile/${encodeURIComponent(person.id)}`}
                        className="button button-light"
                      >
                        View Profile
                      </Link>
                    </div>
                  }
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No connections yet"
              text="Explore events and people nearby to start building your circle."
              href="/explore"
              cta="Explore people"
            />
          )}
        </section>
      )}

      {/* REQUESTS RECEIVED TAB */}
      {activeTab === "received" && (
        <section className="mt-4">
          {respondMutation.isError && (
            <p className="form-error mb-3" role="alert">
              Couldn&apos;t update that request. Please try again.
            </p>
          )}
          {buddiesQuery.isLoading ? (
            <LoadingRows count={2} />
          ) : buddiesQuery.isError ? (
            <div>
              <ErrorState retry={() => void buddiesQuery.refetch()} />
              <p className="subtle" style={{ textAlign: "center", marginTop: 8 }}>
                {formatApiErrorMessage(
                  buddiesQuery.error,
                  "Unable to load incoming requests.",
                )}
              </p>
            </div>
          ) : incomingRequests.length ? (
            <div className="people-grid">
              {incomingRequests.map((person) => (
                <PersonCard
                  key={person.id}
                  person={person}
                  action={
                    <div className="request-actions">
                      <Button
                        disabled={respondMutation.isPending}
                        onClick={() => handleRespond(person.id, "accept")}
                      >
                        <Check size={15} />
                        {respondMutation.isPending ? "Updating…" : "Accept"}
                      </Button>
                      <Button
                        variant="light"
                        disabled={respondMutation.isPending}
                        onClick={() => handleRespond(person.id, "ignore")}
                      >
                        <X size={15} /> Reject
                      </Button>
                    </div>
                  }
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No incoming requests"
              text="When someone sends you a buddy or connection request, it will appear here."
              href="/explore"
              cta="Explore BuddySync"
            />
          )}
        </section>
      )}

      {/* REQUESTS SENT TAB */}
      {activeTab === "sent" && (
        <section className="mt-4">
          {buddiesQuery.isLoading ? (
            <LoadingRows count={2} />
          ) : buddiesQuery.isError ? (
            <div>
              <ErrorState retry={() => void buddiesQuery.refetch()} />
              <p className="subtle" style={{ textAlign: "center", marginTop: 8 }}>
                {formatApiErrorMessage(
                  buddiesQuery.error,
                  "Unable to load sent requests.",
                )}
              </p>
            </div>
          ) : outgoingRequests.length ? (
            <div className="people-grid">
              {outgoingRequests.map((person) => (
                <PersonCard
                  key={person.id}
                  person={person}
                  action={
                    <span className="participation-badge pending">Pending</span>
                  }
                />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No pending sent requests"
              text="Connection requests you send to people on Explore or Events will be tracked here."
              href="/explore"
              cta="Discover people"
            />
          )}
        </section>
      )}

      {/* CHATS TAB (Instagram-style 2-column DM layout) */}
      {activeTab === "chats" && (
        <section className="mt-4">
          {buddiesQuery.isLoading && conversationsQuery.isLoading ? (
            <LoadingRows count={3} />
          ) : (() => {
            const contactMap = new Map<string, { personId: string; name: string; userName?: string; avatarUrl?: string; lastMessage?: string; unreadCount?: number }>();
            const rawConvs = Array.isArray(conversationsQuery.data)
              ? (conversationsQuery.data as unknown as Array<Record<string, unknown>>)
              : (conversations as unknown as Array<Record<string, unknown>>);

            for (const raw of rawConvs) {
              const personObj = raw.person as Record<string, unknown> | undefined;
              const pid = String(raw.otherUserId ?? personObj?.id ?? raw.personId ?? "");
              if (!pid) continue;
              const firstName = String(raw.otherFirstName ?? "").trim();
              const lastName = String(raw.otherLastName ?? "").trim();
              const uname = String(raw.otherUserName ?? personObj?.userName ?? "");
              const name =
                `${firstName} ${lastName}`.trim() ||
                String(personObj?.name ?? raw.personName ?? uname) ||
                "Amigo";
              const avatarUrl = String(
                raw.otherProfileImageUrl ?? personObj?.avatarUrl ?? personObj?.profileImageUrl ?? "",
              );
              const lastMsg =
                typeof raw.lastMessageText === "string"
                  ? raw.lastMessageText
                  : typeof raw.lastMessage === "string"
                    ? raw.lastMessage
                    : "";
              contactMap.set(pid, {
                personId: pid,
                name,
                userName: uname,
                avatarUrl,
                lastMessage: lastMsg,
                unreadCount: typeof raw.unreadCount === "number" ? raw.unreadCount : 0,
              });
            }

            for (const friend of connections) {
              const fRaw = friend as unknown as Record<string, unknown>;
              const fid = String(fRaw.userId ?? friend.id ?? "");
              if (!fid || fid === "undefined") continue;
              if (!contactMap.has(fid)) {
                const fname =
                  `${String(fRaw.firstName ?? "")} ${String(fRaw.lastName ?? "")}`.trim() ||
                  friend.name ||
                  String(fRaw.userName ?? "Amigo");
                contactMap.set(fid, {
                  personId: fid,
                  name: fname,
                  userName: typeof fRaw.userName === "string" ? fRaw.userName : undefined,
                  avatarUrl: friend.avatarUrl ?? (typeof fRaw.profileImageUrl === "string" ? fRaw.profileImageUrl : undefined),
                  lastMessage: "Tap to start chatting",
                  unreadCount: 0,
                });
              }
            }

            const allContacts = [...contactMap.values()];
            const q = chatSearch.trim().toLowerCase();
            const filteredContacts = q
              ? allContacts.filter(
                  (c) =>
                    c.name.toLowerCase().includes(q) ||
                    (c.userName && c.userName.toLowerCase().includes(q)),
                )
              : allContacts;

            const activeContact = allContacts.find((c) => c.personId === activeChatPersonId);

            return (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "minmax(260px, 320px) 1fr",
                  border: "1px solid #ece6de",
                  borderRadius: 20,
                  background: "#fff",
                  overflow: "hidden",
                  minHeight: 520,
                }}
              >
                {/* Left Sidebar: Search + Friends/Conversations List */}
                <aside
                  style={{
                    borderRight: "1px solid #ece6de",
                    display: "flex",
                    flexDirection: "column",
                    background: "#fff",
                  }}
                >
                  <div style={{ padding: "14px 14px 10px", borderBottom: "1px solid #f4efe8" }}>
                    <input
                      type="search"
                      className="input"
                      placeholder="Search Amigos..."
                      value={chatSearch}
                      onChange={(e) => setChatSearch(e.target.value)}
                      style={{ width: "100%", borderRadius: 999, padding: "8px 14px", fontSize: 13 }}
                    />
                  </div>
                  <div
                    style={{
                      padding: "10px 16px 6px",
                      fontSize: 13,
                      fontWeight: 700,
                      color: "#1a1816",
                    }}
                  >
                    Messages
                  </div>
                  <div style={{ flex: 1, overflowY: "auto" }}>
                    {filteredContacts.length > 0 ? (
                      filteredContacts.map((conv) => {
                        const isSelected = activeChatPersonId === conv.personId;
                        return (
                          <button
                            type="button"
                            key={conv.personId}
                            onClick={() => {
                              setActiveChatPersonId(conv.personId);
                              setMobileChatOpen(true);
                              window.history.replaceState(
                                null,
                                "",
                                `/my-amigos?tab=chats&personId=${encodeURIComponent(conv.personId)}`,
                              );
                            }}
                            style={{
                              display: "flex",
                              width: "100%",
                              alignItems: "center",
                              gap: 12,
                              padding: "10px 16px",
                              border: "none",
                              background: isSelected ? "#f6f2ec" : "transparent",
                              cursor: "pointer",
                              textAlign: "left",
                            }}
                          >
                            <Avatar
                              person={{
                                id: conv.personId,
                                name: conv.name,
                                profileImageUrl: conv.avatarUrl,
                              }}
                              size="sm"
                            />
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                                <strong
                                  style={{
                                    fontSize: 14,
                                    color: "#1a1816",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                  }}
                                >
                                  {conv.name}
                                </strong>
                                {(conv.unreadCount ?? 0) > 0 && (
                                  <span
                                    style={{
                                      width: 8,
                                      height: 8,
                                      borderRadius: "50%",
                                      background: "#ff6545",
                                      flexShrink: 0,
                                    }}
                                  />
                                )}
                              </div>
                              <p
                                className="subtle"
                                style={{
                                  margin: 0,
                                  fontSize: 12,
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                }}
                              >
                                {conv.lastMessage || "Tap to start chatting"}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    ) : (
                      <p className="subtle" style={{ padding: "24px 16px", textAlign: "center", fontSize: 13 }}>
                        {q ? "No matching Amigos." : "No Amigos yet."}
                      </p>
                    )}
                  </div>
                </aside>

                {/* Right Pane: Active Chat or Instagram-style Empty State */}
                <section
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    background: "#fff",
                    minWidth: 0,
                  }}
                >
                  {!activeChatPersonId ? (
                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: 32,
                        textAlign: "center",
                      }}
                    >
                      <div
                        style={{
                          width: 64,
                          height: 64,
                          borderRadius: "50%",
                          border: "2px solid #1a1816",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          marginBottom: 14,
                        }}
                      >
                        <MessageCircle size={28} />
                      </div>
                      <h3 style={{ margin: "0 0 6px", fontSize: 18, fontWeight: 700 }}>Your messages</h3>
                      <p className="subtle" style={{ margin: 0, fontSize: 14 }}>
                        Select a friend on the left to start chatting.
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Chat Header */}
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 12,
                          padding: "12px 18px",
                          borderBottom: "1px solid #ece6de",
                        }}
                      >
                        <Avatar
                          person={{
                            id: activeChatPersonId,
                            name: activeContact?.name ?? "Amigo",
                            profileImageUrl: activeContact?.avatarUrl,
                          }}
                          size="sm"
                        />
                        <div style={{ minWidth: 0 }}>
                          <Link
                            href={`/profile/${encodeURIComponent(activeContact?.userName || activeChatPersonId)}`}
                            style={{ fontWeight: 700, fontSize: 14, color: "#1a1816", textDecoration: "none" }}
                          >
                            {activeContact?.name ?? "Amigo"}
                          </Link>
                          {activeContact?.userName && (
                            <div style={{ fontSize: 12, color: "#8b7f75" }}>@{activeContact.userName}</div>
                          )}
                        </div>
                      </div>

                      {/* Messages */}
                      <div style={{ flex: 1, overflowY: "auto", padding: "16px 18px" }}>
                        {conversationQuery.isLoading ? (
                          <LoadingRows count={3} />
                        ) : conversationQuery.isError ? (
                          <p className="subtle" style={{ textAlign: "center", margin: "32px 0" }}>
                            Say hi to start the conversation!
                          </p>
                        ) : (() => {
                          const activeConversation = normalizeConversationDetail(conversationQuery.data);
                          const messages = activeConversation?.messages ?? [];
                          return messages.length > 0 ? (
                            <div className="chat-messages">
                              {messages.map((msg) => (
                                <div
                                  key={msg.id}
                                  className={`chat-bubble ${msg.isMine ? "mine" : "theirs"}`}
                                >
                                  <p style={{ margin: 0 }}>{msg.body}</p>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="subtle" style={{ textAlign: "center", margin: "32px 0" }}>
                              Say hi to start the conversation!
                            </p>
                          );
                        })()}
                      </div>

                      {/* Composer (Instagram pill style) */}
                      <form
                        style={{ padding: "12px 18px", borderTop: "1px solid #ece6de", background: "#fff" }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!messageBody.trim() || !activeChatPersonId) return;
                          sendMessageMutation.mutate(
                            { data: { personId: activeChatPersonId, body: messageBody.trim() } },
                            {
                              onSuccess: () => {
                                setMessageBody("");
                                void qc.invalidateQueries({
                                  queryKey: getGetConversationQueryKey(activeChatPersonId),
                                });
                                void qc.invalidateQueries({
                                  queryKey: getListConversationsQueryKey(),
                                });
                              },
                            },
                          );
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            border: "1px solid #e2dbd0",
                            borderRadius: 999,
                            padding: "6px 8px 6px 16px",
                            background: "#fbfaf8",
                          }}
                        >
                          <input
                            type="text"
                            placeholder="Message..."
                            value={messageBody}
                            onChange={(e) => setMessageBody(e.target.value)}
                            style={{
                              flex: 1,
                              border: "none",
                              background: "transparent",
                              outline: "none",
                              fontSize: 14,
                              color: "#1a1816",
                            }}
                          />
                          <button
                            type="submit"
                            className="button button-dark"
                            style={{ borderRadius: 999, padding: "6px 16px", fontSize: 13 }}
                            disabled={sendMessageMutation.isPending || !messageBody.trim()}
                          >
                            {sendMessageMutation.isPending ? "Sending…" : "Send"}
                          </button>
                        </div>
                      </form>
                    </>
                  )}
                </section>
              </div>
            );
          })()}
        </section>
      )}
    </main>
  );
}
