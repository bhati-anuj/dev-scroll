(function () {
  'use strict';

  const vscode = acquireVsCodeApi();
  const feed = document.getElementById('feed');
  const status = document.getElementById('status');

  /** Cards kept in the DOM. Older ones are recycled so an hour of scrolling stays flat. */
  const MAX_CARDS = 60;
  const RECYCLE_CHUNK = 20;

  let hasMore = true;
  let loading = false;
  let noticeShown = false;

  // A zero-height marker that is always laid out. The footer cannot serve this role:
  // hiding it would set display:none, and an element with no box never intersects.
  const sentinel = document.createElement('div');
  sentinel.className = 'sentinel';

  const footer = document.createElement('div');
  footer.className = 'footer';
  footer.hidden = true;

  const footerText = document.createElement('span');
  const footerButton = document.createElement('button');
  footerButton.type = 'button';
  footerButton.textContent = 'Refresh';
  footerButton.addEventListener('click', function () {
    vscode.postMessage({ type: 'refresh' });
  });
  footer.append(footerText, footerButton);
  feed.append(sentinel, footer);

  const observer = new IntersectionObserver(
    function (entries) {
      for (const entry of entries) {
        if (entry.isIntersecting && hasMore && !loading) {
          requestMore();
        }
      }
    },
    { root: feed, rootMargin: '800px 0px' }
  );
  observer.observe(sentinel);

  // Tracks which card is on screen so the "open source" command knows what you are
  // reading, and so thin cards are filled in only when someone actually reaches them.
  const activeObserver = new IntersectionObserver(
    function (entries) {
      for (const entry of entries) {
        if (!entry.isIntersecting) {
          continue;
        }
        const card = entry.target;
        vscode.postMessage({ type: 'activeItem', url: card.dataset.sourceUrl || '' });

        if (card.dataset.needsEnrichment === 'true') {
          card.dataset.needsEnrichment = 'false';
          vscode.postMessage({
            type: 'enrich',
            id: card.dataset.id,
            url: card.dataset.sourceUrl
          });
        }
      }
    },
    { root: feed, threshold: 0.6 }
  );

  function applySummary(id, summary) {
    const card = feed.querySelector('.card[data-id="' + cssEscape(id) + '"]');
    if (!card) {
      return;
    }
    const target = card.querySelector('.summary');
    if (target) {
      target.textContent = summary;
    }
  }

  function cssEscape(value) {
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function requestMore() {
    loading = true;
    vscode.postMessage({ type: 'loadMore' });
  }

  function setStatus(text) {
    status.textContent = text || '';
  }

  function clearFeed() {
    for (const card of Array.from(feed.querySelectorAll('.card, .notice'))) {
      activeObserver.unobserve(card);
      card.remove();
    }
    hasMore = true;
    noticeShown = false;
    feed.scrollTop = 0;
  }

  function recycle() {
    const cards = feed.querySelectorAll('.card');
    if (cards.length <= MAX_CARDS) {
      return;
    }
    // Removing cards above the viewport shifts scroll position, so compensate.
    let removedHeight = 0;
    for (let i = 0; i < RECYCLE_CHUNK && i < cards.length; i++) {
      removedHeight += cards[i].offsetHeight;
      activeObserver.unobserve(cards[i]);
      cards[i].remove();
    }
    feed.scrollTop = Math.max(0, feed.scrollTop - removedHeight);
  }

  function buildCard(card) {
    const article = document.createElement('article');
    article.className = 'card';
    article.dataset.id = card.id;
    article.dataset.sourceUrl = card.hasSource ? card.sourceUrl : '';
    article.dataset.needsEnrichment = card.needsEnrichment ? 'true' : 'false';

    const meta = document.createElement('div');
    meta.className = 'card-meta';

    const kind = document.createElement('span');
    kind.className = 'kind';
    kind.textContent = card.type;
    meta.append(kind);

    const category = document.createElement('span');
    category.textContent = card.categoryLabel;
    meta.append(category);

    if (card.age) {
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.textContent = '·';
      const age = document.createElement('span');
      age.textContent = card.age;
      meta.append(dot, age);
    }
    article.append(meta);

    const title = document.createElement('h1');
    title.textContent = card.title;
    article.append(title);

    if (card.type === 'meme') {
      const body = document.createElement('pre');
      body.className = 'meme-body';
      body.textContent = card.summary;
      article.append(body);
    } else {
      const summary = document.createElement('p');
      summary.className = 'summary';
      summary.textContent = card.summary;
      article.append(summary);
    }

    if (card.whyItMatters) {
      const matters = document.createElement('div');
      matters.className = 'matters';
      const label = document.createElement('span');
      label.className = 'label';
      label.textContent = 'Why it matters';
      const text = document.createElement('p');
      text.textContent = card.whyItMatters;
      matters.append(label, text);
      article.append(matters);
    }

    const source = document.createElement('div');
    source.className = 'card-source';
    const sourceLabel = document.createElement('span');
    sourceLabel.className = 'label';
    sourceLabel.textContent = 'Source';
    source.append(sourceLabel);

    if (card.hasSource) {
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = card.sourceName;
      const link = document.createElement('button');
      link.type = 'button';
      link.className = 'source-link';
      link.textContent = 'Read source \u2197';
      link.addEventListener('click', function () {
        vscode.postMessage({ type: 'openSource', url: card.sourceUrl });
      });
      source.append(name, link);
    } else {
      const none = document.createElement('span');
      none.className = 'no-source';
      none.textContent =
        card.type === 'meme' ? 'Original, no external source.' : 'No verifiable source link.';
      source.append(none);
    }

    article.append(source);
    return article;
  }

  function showNotice(text) {
    if (noticeShown) {
      return;
    }
    noticeShown = true;
    const notice = document.createElement('div');
    notice.className = 'notice';
    notice.textContent = text;
    feed.insertBefore(notice, feed.firstChild);
  }

  function appendBatch(message) {
    if (message.replace) {
      clearFeed();
    }

    for (const card of message.cards) {
      const element = buildCard(card);
      feed.insertBefore(element, sentinel);
      activeObserver.observe(element);
    }

    if (message.offline) {
      showNotice('Offline: showing bundled developer facts. Refresh once you are back online.');
    } else if (message.degraded) {
      showNotice('One or more sources were unavailable. Showing everything else.');
    }

    recycle();

    hasMore = message.hasMore;
    loading = false;
    setStatus('');

    if (hasMore) {
      footer.hidden = true;
      footer.classList.remove('snap');
    } else {
      footer.hidden = false;
      footer.classList.add('snap');
      footerText.textContent = feed.querySelector('.card')
        ? 'That is everything available right now.'
        : 'No content could be loaded.';
      footerButton.hidden = false;
    }
  }

  function move(direction) {
    const cards = Array.from(feed.querySelectorAll('.card'));
    if (cards.length === 0) {
      return;
    }
    const offset = feed.scrollTop;
    let index = 0;
    for (let i = 0; i < cards.length; i++) {
      if (cards[i].offsetTop <= offset + 4) {
        index = i;
      }
    }
    const target = direction === 'next' ? index + 1 : index - 1;
    if (target < 0) {
      feed.scrollTo({ top: 0 });
      return;
    }
    if (target >= cards.length) {
      feed.scrollTo({ top: feed.scrollHeight });
      return;
    }
    feed.scrollTo({ top: cards[target].offsetTop });
  }

  feed.addEventListener('keydown', function (event) {
    if (event.key === 'j' || event.key === 'ArrowDown' || event.key === 'PageDown') {
      event.preventDefault();
      move('next');
    } else if (event.key === 'k' || event.key === 'ArrowUp' || event.key === 'PageUp') {
      event.preventDefault();
      move('previous');
    }
  });

  window.addEventListener('message', function (event) {
    const message = event.data;
    switch (message.type) {
      case 'batch':
        appendBatch(message);
        break;
      case 'loading':
        loading = true;
        setStatus(message.isFirst ? 'loading' : 'loading more');
        if (message.isFirst) {
          footer.hidden = true;
        }
        break;
      case 'summary':
        applySummary(message.id, message.summary);
        break;
      case 'reset':
        clearFeed();
        break;
      case 'move':
        move(message.direction);
        break;
      case 'error':
        loading = false;
        setStatus('');
        hasMore = false;
        footer.hidden = false;
        footer.classList.add('snap');
        footerText.textContent = message.message;
        break;
    }
  });

  vscode.postMessage({ type: 'ready' });
  feed.focus();
})();
