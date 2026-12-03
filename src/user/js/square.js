/* ============================================================
   USER VIEW — SQUARE
   ------------------------------------------------------------
   Social feed with:
   - 6 tabs (discover / following / announcements / news / academy / live)
   - Create post (modal)
   - Per-post: avatar, name, time, body, like, comment, bookmark, share
   - Comments modal

   Storage:
   - Posts live in LS 'itfx_square_posts' (array), seeded on first
     load with 2 sample posts.
   - Per-user like/bookmark state is tracked in post.likedBy[] and
     post.bookmarkedBy[] arrays so switching accounts behaves correctly.

   Only 'discover' tab shows the real feed. Other tabs are placeholders.
   ============================================================ */

(function () {
  'use strict';

  var V = window.Views = window.Views || {};
  var unsubs = [];

  var POSTS_KEY = 'itfx_square_posts';

  /* ---------------- helpers ---------------- */

  function user() { return App.getCurrentUser(); }

  function loadPosts() {
    var posts = Store.get(POSTS_KEY, null);
    if (!Array.isArray(posts)) {
      posts = seedPosts();
      Store.set(POSTS_KEY, posts);
    }
    return posts;
  }
  function savePosts(posts) {
    Store.set(POSTS_KEY, Array.isArray(posts) ? posts : []);
  }

  function seedPosts() {
    return [
      {
        id: 'pst_' + Date.now() + '_a',
        userId: 'seed_alex',
        userName: 'Alex Morgan',
        initial: 'A',
        time: '5m ago',
        body: 'Bitcoin breaking through resistance at $35K. Next stop $40K if momentum holds.',
        likes: 124,
        likedBy: [],
        bookmarkedBy: [],
        comments: []
      },
      {
        id: 'pst_' + Date.now() + '_s',
        userId: 'seed_sarah',
        userName: 'Sarah Chen',
        initial: 'S',
        time: '30m ago',
        body: 'Ethereum merge anniversary coming up. Layer 2 adoption is exploding. Bullish on ETH long term.',
        likes: 89,
        likedBy: [],
        bookmarkedBy: [],
        comments: []
      }
    ];
  }

  function capFirst(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

  /* ---------------- tabs ---------------- */

  function tabsRow() {
    var current = App.getViewState('squareTab') || 'discover';
    var tabs = ['discover', 'following', 'announcements', 'news', 'academy', 'live'];
    return ''
      + '<div class="tabs" style="display:flex;gap:4px;border-bottom:1px solid var(--platinum);'
      +     'margin-bottom:16px;overflow-x:auto">'
      +   tabs.map(function (t) {
          return '<div data-square-tab="' + t + '" style="padding:10px 18px;font-size:13px;'
            + 'font-weight:700;cursor:pointer;white-space:nowrap;border-bottom:2px solid transparent;'
            + (current === t ? 'color:var(--primary);border-bottom-color:var(--gold)' : 'color:var(--ts)')
            + '">' + capFirst(t) + '</div>';
        }).join('')
      + '</div>';
  }

  /* ---------------- feed ---------------- */

  function renderPost(post) {
    var u = user();
    var liked = u && Array.isArray(post.likedBy) && post.likedBy.indexOf(u.id) >= 0;
    var bookmarked = u && Array.isArray(post.bookmarkedBy) && post.bookmarkedBy.indexOf(u.id) >= 0;
    var likeCount = post.likes || 0;

    return ''
      + '<div class="post" style="background:rgba(255,255,255,.75);border:1px solid var(--platinum);'
      +     'border-radius:16px;padding:18px;margin-bottom:14px">'
      +   '<div style="display:flex;align-items:center;gap:12px;margin-bottom:10px">'
      +     '<div style="width:38px;height:38px;border-radius:50%;'
      +       'background:linear-gradient(135deg,var(--primary),var(--navy));'
      +       'color:#fff;display:flex;align-items:center;justify-content:center;'
      +       'font-weight:800;font-size:14px">' + esc(post.initial || '?') + '</div>'
      +     '<div>'
      +       '<div style="font-size:13px;font-weight:800">' + esc(post.userName || 'Anonymous') + '</div>'
      +       '<div style="font-size:11px;color:var(--ts)">' + esc(post.time || '') + '</div>'
      +     '</div>'
      +   '</div>'
      +   '<div style="font-size:13px;line-height:1.6;margin-bottom:14px">' + esc(post.body || '') + '</div>'
      +   '<div style="display:flex;gap:18px;font-size:12px;font-weight:600;color:var(--ts)">'
      +     '<div data-post-like="' + esc(post.id) + '" '
      +       'style="cursor:pointer;display:flex;align-items:center;gap:4px;'
      +       (liked ? 'color:var(--error)' : '') + '">'
      +       '<i class="' + (liked ? 'fas' : 'far') + ' fa-heart"></i> ' + likeCount + '</div>'
      +     '<div data-post-comment="' + esc(post.id) + '" '
      +       'style="cursor:pointer;display:flex;align-items:center;gap:4px">'
      +       '<i class="fas fa-comment"></i> ' + (post.comments || []).length + '</div>'
      +     '<div data-post-share="' + esc(post.id) + '" '
      +       'style="cursor:pointer;display:flex;align-items:center;gap:4px">'
      +       '<i class="fas fa-share"></i> Share</div>'
      +     '<div data-post-bookmark="' + esc(post.id) + '" '
      +       'style="cursor:pointer;display:flex;align-items:center;gap:4px;'
      +       (bookmarked ? 'color:var(--gold)' : '') + '">'
      +       '<i class="' + (bookmarked ? 'fas' : 'far') + ' fa-bookmark"></i></div>'
      +   '</div>'
      + '</div>';
  }

  function feedBody() {
    var tab = App.getViewState('squareTab') || 'discover';
    if (tab !== 'discover') {
      return ''
        + '<div class="card">'
        +   '<div class="empty"><i class="fas fa-comments"></i>'
        +     '<p>' + capFirst(tab) + ' is not available in this demo.</p></div>'
        + '</div>';
    }
    var posts = loadPosts();
    if (posts.length === 0) {
      return ''
        + '<div class="card">'
        +   '<div class="empty"><i class="fas fa-comments"></i>'
        +     '<p>No posts yet. Be the first to share!</p></div>'
        + '</div>';
    }
    return posts.slice().reverse().map(renderPost).join('');
  }

  /* ---------------- view module ---------------- */

  function render() {
    return ''
      + tabsRow()
      + '<button class="btn btn-primary mb-16" type="button" id="createPostBtn" '
      +   'style="margin-bottom:16px"><i class="fas fa-plus"></i> Create Post</button>'
      + '<div id="postList">' + feedBody() + '</div>';
  }

  function mount() {
    /* ------- tab switching ------- */
    Utils.qsa('[data-square-tab]').forEach(function (el) {
      el.addEventListener('click', function () {
        App.setViewState('squareTab', el.dataset.squareTab);
        Router.replace('square');
      });
    });

    /* ------- create post ------- */
    var createBtn = document.getElementById('createPostBtn');
    if (createBtn) createBtn.addEventListener('click', openCreatePostModal);

    /* ------- post interactions ------- */
    bindPostHandlers();
  }

  function unmount() {
    unsubs.forEach(function (u) { try { u(); } catch (e) {} });
    unsubs = [];
  }

  /* ---------------- internals ---------------- */

  function bindPostHandlers() {
    Utils.qsa('[data-post-like]').forEach(function (el) {
      if (el.dataset.bound === '1') return;
      el.dataset.bound = '1';
      el.addEventListener('click', function () {
        toggleLike(el.dataset.postLike);
      });
    });

    Utils.qsa('[data-post-bookmark]').forEach(function (el) {
      if (el.dataset.bound === '1') return;
      el.dataset.bound = '1';
      el.addEventListener('click', function () {
        toggleBookmark(el.dataset.postBookmark);
      });
    });

    Utils.qsa('[data-post-comment]').forEach(function (el) {
      if (el.dataset.bound === '1') return;
      el.dataset.bound = '1';
      el.addEventListener('click', function () {
        openCommentsModal(el.dataset.postComment);
      });
    });

    Utils.qsa('[data-post-share]').forEach(function (el) {
      if (el.dataset.bound === '1') return;
      el.dataset.bound = '1';
      el.addEventListener('click', function () {
        sharePost(el.dataset.postShare);
      });
    });
  }

  function refreshFeed() {
    var container = document.getElementById('postList');
    if (container) {
      container.innerHTML = feedBody();
      bindPostHandlers();
    }
  }

  function toggleLike(postId) {
    var u = user();
    if (!u) return;
    var posts = loadPosts();
    for (var i = 0; i < posts.length; i++) {
      if (posts[i].id !== postId) continue;
      var p = posts[i];
      p.likedBy = Array.isArray(p.likedBy) ? p.likedBy : [];
      var idx = p.likedBy.indexOf(u.id);
      if (idx >= 0) {
        p.likedBy.splice(idx, 1);
        p.likes = Math.max(0, (p.likes || 0) - 1);
      } else {
        p.likedBy.push(u.id);
        p.likes = (p.likes || 0) + 1;
      }
      break;
    }
    savePosts(posts);
    refreshFeed();
  }

  function toggleBookmark(postId) {
    var u = user();
    if (!u) return;
    var posts = loadPosts();
    for (var i = 0; i < posts.length; i++) {
      if (posts[i].id !== postId) continue;
      var p = posts[i];
      p.bookmarkedBy = Array.isArray(p.bookmarkedBy) ? p.bookmarkedBy : [];
      var idx = p.bookmarkedBy.indexOf(u.id);
      if (idx >= 0) {
        p.bookmarkedBy.splice(idx, 1);
        Toast.info('Bookmark removed');
      } else {
        p.bookmarkedBy.push(u.id);
        Toast.success('Bookmarked');
      }
      break;
    }
    savePosts(posts);
    refreshFeed();
  }

  function sharePost(postId) {
    var link = window.location.href.split('?')[0].split('#')[0] + '?post=' + postId;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link)
        .then(function () { Toast.success('Link copied'); })
        .catch(function () { Toast.info('Link: ' + link); });
    } else {
      Toast.info('Link: ' + link);
    }
  }

  /* ---------------- create post ---------------- */

  function openCreatePostModal() {
    Modal.open(
      '<h2>Create Post</h2>'
      + '<div class="form-group">'
      +   '<label>What&rsquo;s on your mind?</label>'
      +   '<textarea class="form-control" id="newPostTxt" rows="5" '
      +     'placeholder="Share your thoughts..." '
      +     'style="resize:vertical;font-family:inherit"></textarea>'
      + '</div>'
      + '<button class="btn btn-primary" type="button" id="publishPostBtn">Publish</button>'
    );

    var btn = document.getElementById('publishPostBtn');
    if (btn) btn.addEventListener('click', publishPost);
  }

  function publishPost() {
    var u = user();
    if (!u) return;
    var ta = document.getElementById('newPostTxt');
    var txt = (ta && ta.value || '').trim();
    if (!txt) { Toast.error('Write something first'); return; }

    var posts = loadPosts();
    posts.push({
      id: 'pst_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      userId: u.id,
      userName: u.name || 'Anonymous',
      initial: (u.name || '?').charAt(0).toUpperCase(),
      time: 'Just now',
      body: txt,
      likes: 0,
      likedBy: [],
      bookmarkedBy: [],
      comments: []
    });
    savePosts(posts);
    Modal.close();
    Toast.success('Post published');
    Router.replace('square');
  }

  /* ---------------- comments ---------------- */

  function openCommentsModal(postId) {
    var u = user();
    var posts = loadPosts();
    var post = null;
    for (var i = 0; i < posts.length; i++) if (posts[i].id === postId) { post = posts[i]; break; }
    if (!post) return;

    var commentsList = (post.comments || []).map(function (c) {
      return ''
        + '<div style="padding:8px 0;border-bottom:1px solid var(--gl)">'
        +   '<div style="font-size:12px;font-weight:800">' + esc(c.user || 'User') + '</div>'
        +   '<div style="font-size:12px;color:var(--ts);font-weight:500">' + esc(c.text || '') + '</div>'
        + '</div>';
    }).join('');

    var body = ''
      + '<h2>Comments</h2>'
      + '<div style="margin-bottom:16px;max-height:280px;overflow-y:auto">'
      +   (commentsList || '<div class="empty" style="padding:10px"><p>No comments yet</p></div>')
      + '</div>'
      + '<div class="form-group">'
      +   '<input type="text" class="form-control" id="commentTxt" placeholder="Add a comment...">'
      + '</div>'
      + '<button class="btn btn-primary" type="button" id="submitCommentBtn">Post Comment</button>';

    Modal.open(body);

    var submit = document.getElementById('submitCommentBtn');
    if (submit) {
      submit.addEventListener('click', function () {
        var inp = document.getElementById('commentTxt');
        var txt = (inp && inp.value || '').trim();
        if (!txt) return;

        var all = loadPosts();
        for (var j = 0; j < all.length; j++) {
          if (all[j].id !== postId) continue;
          all[j].comments = all[j].comments || [];
          all[j].comments.push({ user: u.name || 'You', text: txt });
          break;
        }
        savePosts(all);
        Modal.close();
        Toast.success('Comment posted');
        Router.replace('square');
      });
    }
  }

  V.square = { render: render, mount: mount, unmount: unmount };

})();