// Jay's Bharatdit frontend. Add your Supabase project URL and anon key below.
const SUPABASE_URL = "https://hwiejseaphdftatfkzwp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_Qztt3VDg2BFCvWLTaKJF4A_twneX85k";

const configured = SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("YOUR_") && !SUPABASE_ANON_KEY.includes("YOUR_");
const db = configured && window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const $ = (id) => document.getElementById(id);
let currentUser = null;
let activeFilter = "home";
let activeCommunity = null;
let activeCommentPost = null;
let authMode = "login";
let postsCache = [];

const communities = {
  India: "🇮🇳",
  Cricket: "🏏",
  IndianMemes: "😂",
  Technology: "💻",
  Students: "📚"
};

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.remove("hidden");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => $("toast").classList.add("hidden"), 3000);
}

function showNotice(message) {
  $("notice").textContent = message;
  $("notice").classList.remove("hidden");
}

function hideNotice() {
  $("notice").classList.add("hidden");
}

function showModal(id) {
  $(id).classList.remove("hidden");
}

function closeModal(id) {
  $(id).classList.add("hidden");
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function timeAgo(date) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 1000));

  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;

  return `${Math.floor(seconds / 86400)}d ago`;
}

function requireBackend() {
  if (!db) {
    toast("Connect Supabase first — see SETUP.md.");
    return false;
  }

  return true;
}

function openAuth(mode = "login") {
  authMode = mode;

  $("authTitle").textContent = mode === "signup"
    ? "Create your account"
    : "Welcome to Jay's Bharatdit";

  $("authSubmit").textContent = mode === "signup"
    ? "Create account"
    : "Log in";

  $("usernameLabel").classList.toggle("hidden", mode !== "signup");
  $("authPassword").autocomplete = mode === "signup"
    ? "new-password"
    : "current-password";

  $("authSwitch").innerHTML = mode === "signup"
    ? 'Already a member? <button type="button" id="switchToLogin">Log in</button>'
    : 'New here? <button type="button" id="switchToSignup">Create an account</button>';

  showModal("authModal");
}

function updateAuthUI() {
  $("loginBtn").classList.toggle("hidden", !!currentUser);
  $("signupBtn").classList.toggle("hidden", !!currentUser);
  $("userMenu").classList.toggle("hidden", !currentUser);

  $("userMenu").textContent = (
    currentUser?.user_metadata?.username ||
    currentUser?.email ||
    "U"
  ).slice(0, 1).toUpperCase();
}

async function loadPosts() {
  if (!db) {
    $("posts").innerHTML = `
      <div class="empty-card">
        <strong>Welcome to Jay's Bharatdit 🇮🇳</strong>
        <p>Connect your free Supabase backend to load and publish real community posts.</p>
        <p>Follow <b>SETUP.md</b> in the project folder to get started.</p>
      </div>`;

    $("postCount").textContent = "0";
    return;
  }

  hideNotice();
  $("posts").innerHTML = '<div class="loading-card">Loading posts…</div>';

  let query = db
    .from("posts")
    .select("id,title,body,community,created_at,user_id,profiles(username),votes(id,value,user_id),comments(count)")
    .order("created_at", { ascending: activeFilter !== "popular" })
    .limit(50);

  if (activeCommunity) {
    query = query.eq("community", activeCommunity);
  }

  if (activeFilter === "popular") {
    query = query.order("created_at", { ascending: false });
  }

  const search = $("searchInput").value.trim();

  if (search) {
    query = query.or(`title.ilike.%${search}%,body.ilike.%${search}%`);
  }

  const { data, error } = await query;

  if (error) {
    $("posts").innerHTML = `
      <div class="empty-card">
        Could not load posts. Check that you ran <b>schema.sql</b> and enabled the policies.
        <br><small>${escapeHTML(error.message)}</small>
      </div>`;
    return;
  }

  postsCache = data || [];
  $("postCount").textContent = String(postsCache.length);

  renderPosts(postsCache);
}

function renderPosts(posts) {
  if (!posts.length) {
    $("posts").innerHTML = '<div class="empty-card">No posts here yet. Be the first to start a conversation! ✨</div>';
    return;
  }

  $("posts").innerHTML = posts.map(post => {
    const score = (post.votes || []).reduce((sum, vote) => sum + vote.value, 0);

    const myVote = (post.votes || [])
      .find(v => v.user_id === currentUser?.id)?.value || 0;

    const comments = post.comments?.[0]?.count || 0;
    const username = post.profiles?.username || "Jay's Bharatdit member";
    const body = post.body
      ? `<p class="post-body">${escapeHTML(post.body)}</p>`
      : "";

    const deleteButton = currentUser?.id === post.user_id
      ? '<button class="action-btn" data-delete-post>🗑 Delete</button>'
      : "";

    return `
      <article class="post-card" data-post="${post.id}">
        <div class="vote-column">
          <button class="vote-btn ${myVote === 1 ? "voted" : ""}" data-vote="1" aria-label="Upvote">▲</button>
          <span class="vote-count">${score}</span>
          <button class="vote-btn ${myVote === -1 ? "voted" : ""}" data-vote="-1" aria-label="Downvote">▼</button>
        </div>

        <div class="post-content">
          <div class="post-meta">
            <span class="community-pill">
              ${communities[post.community] || "💬"} r/${escapeHTML(post.community)}
            </span>
            <span>·</span>
            <span>Posted by u/${escapeHTML(username)}</span>
            <span>·</span>
            <span>${timeAgo(post.created_at)}</span>
          </div>

          <h3 class="post-title">${escapeHTML(post.title)}</h3>

          ${body}

          <div class="post-actions">
            <button class="action-btn" data-comments>▤ ${comments} comments</button>
            <button class="action-btn" data-share>↗ Share</button>
            ${deleteButton}
          </div>
        </div>
      </article>
    `;
  }).join("");
}

// DELETE POST FEATURE
async function deletePost(postId) {
  if (!requireBackend()) return;

  if (!currentUser) {
    return openAuth("login");
  }

  const confirmed = confirm("Are you sure you want to delete this post?");

  if (!confirmed) return;

  const { error } = await db
    .from("posts")
    .delete()
    .eq("id", postId)
    .eq("user_id", currentUser.id);

  if (error) {
    return toast(error.message);
  }

  toast("Post deleted successfully! 🗑");
  await loadPosts();
}

async function submitPost(event) {
  event.preventDefault();

  if (!requireBackend()) return;
  if (!currentUser) return openAuth("login");

  const title = $("postTitle").value.trim();
  const body = $("postBody").value.trim();
  const community = $("postCommunity").value;

  if (!title) return toast("Please add a title.");

  const { error } = await db
    .from("posts")
    .insert({
      title,
      body,
      community,
      user_id: currentUser.id
    });

  if (error) return toast(error.message);

  $("postForm").reset();
  closeModal("postModal");

  toast("Your post is live! 🇮🇳");

  loadPosts();
}

async function vote(postId, value) {
  if (!requireBackend()) return;
  if (!currentUser) return openAuth("login");

  const { data: existing, error: findError } = await db
    .from("votes")
    .select("id,value")
    .eq("post_id", postId)
    .eq("user_id", currentUser.id)
    .maybeSingle();

  if (findError) return toast(findError.message);

  let result;

  if (existing?.value === value) {
    result = await db.from("votes").delete().eq("id", existing.id);
  } else if (existing) {
    result = await db.from("votes").update({ value }).eq("id", existing.id);
  } else {
    result = await db.from("votes").insert({
      post_id: postId,
      user_id: currentUser.id,
      value
    });
  }

  if (result.error) return toast(result.error.message);

  loadPosts();
}

async function openComments(postId) {
  if (!requireBackend()) return;

  activeCommentPost = postId;

  $("commentsList").innerHTML = '<div class="loading-card">Loading comments…</div>';

  showModal("commentsModal");

  const { data, error } = await db
    .from("comments")
    .select("id,body,created_at,profiles(username)")
    .eq("post_id", postId)
    .order("created_at", { ascending: true });

  if (error) {
    return $("commentsList").textContent = error.message;
  }

  $("commentsList").innerHTML = data.length
    ? data.map(c => `
        <div class="comment-item">
          <div class="comment-meta">
            u/${escapeHTML(c.profiles?.username || "member")} · ${timeAgo(c.created_at)}
          </div>
          <div class="comment-text">${escapeHTML(c.body)}</div>
        </div>
      `).join("")
    : '<div class="empty-card">No comments yet. Start the discussion.</div>';
}

async function submitComment(event) {
  event.preventDefault();

  if (!requireBackend()) return;
  if (!currentUser) return openAuth("login");

  const body = $("commentBody").value.trim();

  if (!body || !activeCommentPost) return;

  const { error } = await db
    .from("comments")
    .insert({
      post_id: activeCommentPost,
      body,
      user_id: currentUser.id
    });

  if (error) return toast(error.message);

  $("commentBody").value = "";

  await openComments(activeCommentPost);
  loadPosts();
}

async function handleAuth(event) {
  event.preventDefault();

  if (!requireBackend()) return;

  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;

  let result;

  if (authMode === "signup") {
    const username = $("authUsername").value.trim().replace(/^@/, "");

    if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) {
      return toast("Username must be 3–24 letters, numbers or underscores.");
    }

    result = await db.auth.signUp({
      email,
      password,
      options: {
        data: { username }
      }
    });

    if (!result.error && !result.data.session) {
      closeModal("authModal");
      return toast("Check your email to confirm your account, then log in.");
    }
  } else {
    result = await db.auth.signInWithPassword({
      email,
      password
    });
  }

  if (result.error) return toast(result.error.message);

  currentUser = result.data.user;

  updateAuthUI();
  closeModal("authModal");

  toast(authMode === "signup"
    ? "Welcome to Jay's Bharatdit!"
    : "You're logged in.");

  loadPosts();
}

async function init() {
  $("loginBtn").addEventListener("click", () => openAuth("login"));
  $("signupBtn").addEventListener("click", () => openAuth("signup"));

  $("createPostBtn").addEventListener("click", () =>
    currentUser ? showModal("postModal") : openAuth("login")
  );

  $("rightCreateBtn").addEventListener("click", () =>
    currentUser ? showModal("postModal") : openAuth("login")
  );

  $("authForm").addEventListener("submit", handleAuth);
  $("postForm").addEventListener("submit", submitPost);
  $("commentForm").addEventListener("submit", submitComment);

  $("searchInput").addEventListener("input", () => {
    clearTimeout(init.searchTimer);
    init.searchTimer = setTimeout(loadPosts, 350);
  });

  document.addEventListener("click", async event => {
    const close = event.target.closest("[data-close]");

    if (close) {
      closeModal(close.dataset.close);
    }

    if (
      event.target.id === "authModal" ||
      event.target.id === "postModal" ||
      event.target.id === "commentsModal"
    ) {
      closeModal(event.target.id);
    }

    if (event.target.closest("#switchToSignup")) {
      openAuth("signup");
    }

    if (event.target.closest("#switchToLogin")) {
      openAuth("login");
    }

    if (event.target.closest("#userMenu")) {
      if (confirm("Log out of Jay's Bharatdit?")) {
        await db?.auth.signOut();

        currentUser = null;

        updateAuthUI();
        toast("Logged out.");

        loadPosts();
      }
    }

    // DELETE BUTTON CLICK
    const deleteBtn = event.target.closest("[data-delete-post]");

    if (deleteBtn) {
      const postCard = deleteBtn.closest("[data-post]");

      if (postCard) {
        await deletePost(postCard.dataset.post);
      }

      return;
    }

    const voteBtn = event.target.closest("[data-vote]");

    if (voteBtn) {
      return vote(
        voteBtn.closest("[data-post]").dataset.post,
        Number(voteBtn.dataset.vote)
      );
    }

    const postCard = event.target.closest("[data-post]");

    if (postCard && event.target.closest("[data-comments]")) {
      return openComments(postCard.dataset.post);
    }

    if (postCard && event.target.closest("[data-share]")) {
      const url = `${location.origin}${location.pathname}#post-${postCard.dataset.post}`;

      try {
        await navigator.clipboard.writeText(url);
        toast("Post link copied.");
      } catch {
        toast(url);
      }
    }

    const communityLink = event.target.closest("[data-community]");

    if (communityLink) {
      event.preventDefault();

      activeCommunity = communityLink.dataset.community;

      $("feedTitle").textContent = `r/${activeCommunity}`;
      $("feedSubtitle").textContent = "Community discussions";

      loadPosts();
    }

    const filterLink = event.target.closest("[data-filter]");

    if (filterLink) {
      event.preventDefault();

      activeFilter = filterLink.dataset.filter;
      activeCommunity = null;

      $("feedTitle").textContent =
        activeFilter === "popular"
          ? "Popular posts"
          : activeFilter === "latest"
          ? "Latest posts"
          : "Home feed";

      $("feedSubtitle").textContent = "Conversations from across Bharat";

      loadPosts();
    }
  });

  if (db) {
    const { data } = await db.auth.getSession();

    currentUser = data.session?.user || null;

    db.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user || null;
      updateAuthUI();
    });
  } else {
    showNotice("Setup needed: add your Supabase URL and anon key in app.js, then publish this folder to GitHub Pages.");
  }

  updateAuthUI();
  loadPosts();
}

document.addEventListener("DOMContentLoaded", init);
