// Shuffle PI cards into a random order on each page load (Fisher–Yates)
(() => {
  const piGrid = document.querySelector('#pis .grid');
  if (!piGrid) return;
  const cards = Array.from(piGrid.querySelectorAll(':scope > .card'));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  cards.forEach(card => piGrid.appendChild(card));
})();

const publicationList = document.getElementById('publicationList');
const authorFilter = document.getElementById('authorFilter');
const zoteroGroupId = '6082964';
const zoteroEndpoint = `https://api.zotero.org/groups/${zoteroGroupId}/items/top?format=json&limit=100&include=data&key=litMX2JPsReNZF2wvaQjnn4Y`;
const PAGE_SIZE = 12;
let zoteroItems = [];
let filteredItems = [];
let currentPage = 1;

const publicationPagination = document.createElement('nav');
publicationPagination.className = 'pagination';
publicationPagination.setAttribute('aria-label', 'Publication pages');
if (publicationList) publicationList.after(publicationPagination);

const formatAuthors = (creators = []) => {
  const names = creators
    .filter(c => c.name || c.firstName || c.lastName)
    .map(c => c.name || [c.firstName, c.lastName].filter(Boolean).join(' '));

  if (!names.length) return '';
  if (names.length <= 3) return names.join(', ');
  return `${names.slice(0, 3).join(', ')} et al.`;
};

const getPublicationYear = item => {
  const year = item.data.publicationYear || item.data.date?.slice(0, 4);
  return year || 'n.d.';
};

const getLink = item => {
  if (item.data.url) return item.data.url;
  if (item.data.DOI) return `https://doi.org/${item.data.DOI}`;
  return null;
};

const createPublicationHtml = item => {
  const authors = formatAuthors(item.data.creators);
  const title = item.data.title || 'Untitled publication';
  const journal = item.data.publicationTitle || item.data.publication || item.data.archiveTitle || '';
  const year = getPublicationYear(item);
  const link = getLink(item);
  const sourceText = journal ? `${journal}, ${year}` : year;
  const anchor = link ? ` <a href="${link}" target="_blank" rel="noreferrer noopener">${journal ? journal : 'View publication'}</a>` : '';

  return `
    <article class="publication-item">
      <p>
        ${authors ? `${authors} ` : ''}
        <br /><strong>${title}</strong><br />${sourceText}.${anchor}
      </p>
    </article>
  `;
};

const authorMatches = (item, query) => {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) return true;
  return (item.data.creators || []).some(author => {
    const name = author.name || [author.firstName, author.lastName].filter(Boolean).join(' ');
    return name.toLowerCase().includes(normalizedQuery);
  });
};

const renderPagination = totalPages => {
  if (totalPages <= 1) {
    publicationPagination.innerHTML = '';
    return;
  }

  const button = (label, page, { disabled = false, current = false, aria } = {}) =>
    `<button type="button" data-page="${page}"${disabled ? ' disabled' : ''}${current ? ' aria-current="page"' : ''}${aria ? ` aria-label="${aria}"` : ''}>${label}</button>`;

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1)
    .map(page => button(page, page, { current: page === currentPage, aria: `Page ${page}` }))
    .join('');

  publicationPagination.innerHTML =
    button('&lsaquo; Previous', currentPage - 1, { disabled: currentPage === 1, aria: 'Previous page' }) +
    pages +
    button('Next &rsaquo;', currentPage + 1, { disabled: currentPage === totalPages, aria: 'Next page' });
};

const renderPublications = () => {
  if (!filteredItems.length) {
    publicationList.innerHTML = `
      <article class="publication-item">
        <p>No publications matched that author filter.</p>
      </article>
    `;
    renderPagination(0);
    return;
  }

  const totalPages = Math.ceil(filteredItems.length / PAGE_SIZE);
  currentPage = Math.min(Math.max(currentPage, 1), totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;

  publicationList.innerHTML = filteredItems.slice(start, start + PAGE_SIZE).map(createPublicationHtml).join('');
  renderPagination(totalPages);
};

const setPublications = items => {
  filteredItems = items
    .filter(item => item.data && item.data.title)
    .sort((a, b) => {
      const yearA = parseInt(getPublicationYear(a), 10) || 0;
      const yearB = parseInt(getPublicationYear(b), 10) || 0;
      return yearB - yearA;
    });
  currentPage = 1;
  renderPublications();
};

publicationPagination.addEventListener('click', event => {
  const target = event.target.closest('button[data-page]');
  if (!target || target.disabled) return;
  currentPage = Number(target.dataset.page);
  renderPublications();
  const top = publicationList.getBoundingClientRect().top;
  if (top < 0) publicationList.scrollIntoView({ block: 'start' });
});

const showError = message => {
  publicationList.innerHTML = `
    <article class="publication-item">
      <p>Unable to load publications: ${message}</p>
    </article>
  `;
};

const updateFilter = () => {
  const query = authorFilter.value;
  setPublications(zoteroItems.filter(item => authorMatches(item, query)));
};

if (authorFilter) {
  authorFilter.addEventListener('input', updateFilter);
}

(async () => {
  if (!publicationList) return;

  try {
    // Zotero returns at most 100 items per request: page through the whole library
    const items = [];
    let total = Infinity;
    while (items.length < total) {
      const response = await fetch(`${zoteroEndpoint}&start=${items.length}`);
      if (!response.ok) {
        throw new Error(`${response.status} ${response.statusText}`);
      }
      total = parseInt(response.headers.get('Total-Results'), 10) || 0;
      const batch = await response.json();
      if (!batch.length) break;
      items.push(...batch);
    }

    zoteroItems = items;
    updateFilter();
  } catch (error) {
    showError(error.message);
  }
})();
