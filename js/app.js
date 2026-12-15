(() => {
  const FREE_SHIPPING_THRESHOLD = 50;
  const CATEGORIES = ['Lighting', 'Textiles', 'Decor', 'Atmosphere'];
  const data = window.NESTORA_DATA || { products: [], featuredCollections: [] };
  const PRODUCTS = data.products;
  const FEATURED_SLIDES = data.featuredCollections;

  const state = {
    page: document.body.dataset.page || 'home',
    filter: 'all',
    sort: 'featured',
    searchQuery: '',
    featuredIdx: 0,
    cart: loadStorage('nestora_cart', [])
  };

  function loadStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage failures
    }
  }

  function formatPrice(amount) {
    return `$${amount.toFixed(2)}`;
  }

  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  }

  // NAVIGATION (Shop dropdown + mobile drawer)
  function setupNavigation() {
    const dropdownItems = document.querySelectorAll('.nav-item.has-dropdown');
    dropdownItems.forEach((item) => {
      const trigger = item.querySelector('.dropdown-trigger');
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !item.classList.contains('is-open');
        dropdownItems.forEach((other) => {
          other.classList.remove('is-open');
          other.querySelector('.dropdown-trigger').setAttribute('aria-expanded', 'false');
        });
        if (willOpen) {
          item.classList.add('is-open');
          trigger.setAttribute('aria-expanded', 'true');
        }
      });
    });

    document.addEventListener('click', () => {
      dropdownItems.forEach((item) => {
        item.classList.remove('is-open');
        item.querySelector('.dropdown-trigger').setAttribute('aria-expanded', 'false');
      });
    });

    const mobileBtn = document.getElementById('mobileMenuBtn');
    const mobileNav = document.getElementById('mobileNav');
    if (mobileBtn && mobileNav) {
      mobileBtn.addEventListener('click', () => {
        const open = mobileNav.hidden;
        mobileNav.hidden = !open;
        mobileBtn.setAttribute('aria-expanded', String(open));
      });
    }
  }

  // PRODUCT CARD TEMPLATE (No wishlist/love button)
  function createProductCardHTML(product) {
    return `
      <article class="product-card" data-product-id="${product.id}">
        <div>
          <div class="product-media" data-action="quickview" data-id="${product.id}">
            <img src="${product.image}" alt="${product.name}" loading="lazy" />
            <span class="product-tag">${product.tag}</span>
          </div>
          <div class="product-meta">
            <span class="product-cat">${product.category}</span>
            <h3 class="product-title" data-action="quickview" data-id="${product.id}">${product.name}</h3>
            <p class="product-sub">${product.subtitle}</p>
          </div>
        </div>
        <div class="product-bottom">
          <span class="product-price">${formatPrice(product.price)}</span>
          <button class="add-btn" type="button" data-action="add" data-id="${product.id}">Add to Bag</button>
        </div>
      </article>
    `;
  }

  function bindProductGridEvents(containerEl) {
    if (!containerEl) return;
    containerEl.addEventListener('click', (e) => {
      const target = e.target.closest('[data-action]');
      if (!target) return;
      const action = target.getAttribute('data-action');
      const id = target.getAttribute('data-id');
      if (action === 'add') addToCart(id);
      if (action === 'quickview') openQuickView(id);
    });
  }

  // HOME PAGE INIT
  function initHomePage() {
    const eyebrowEl = document.getElementById('featuredEyebrow');
    const titleEl = document.getElementById('featuredTitle');
    const descEl = document.getElementById('featuredDesc');
    const imgEl = document.getElementById('featuredBannerImg');
    const prevBtn = document.getElementById('featuredPrevBtn');
    const nextBtn = document.getElementById('featuredNextBtn');

    function renderFeaturedSlide() {
      const slide = FEATURED_SLIDES[state.featuredIdx];
      if (!slide) return;
      eyebrowEl.textContent = slide.eyebrow;
      titleEl.textContent = slide.title;
      descEl.textContent = slide.desc;
      imgEl.src = slide.image;
      imgEl.alt = slide.title;
    }

    if (prevBtn && nextBtn) {
      prevBtn.addEventListener('click', () => {
        state.featuredIdx = (state.featuredIdx - 1 + FEATURED_SLIDES.length) % FEATURED_SLIDES.length;
        renderFeaturedSlide();
      });
      nextBtn.addEventListener('click', () => {
        state.featuredIdx = (state.featuredIdx + 1) % FEATURED_SLIDES.length;
        renderFeaturedSlide();
      });
    }

    const homeFeaturedGrid = document.getElementById('homeFeaturedGrid');
    if (homeFeaturedGrid) {
      const featuredItems = PRODUCTS.filter((p) => p.featured).slice(0, 4);
      homeFeaturedGrid.innerHTML = featuredItems.map(createProductCardHTML).join('');
      bindProductGridEvents(homeFeaturedGrid);
    }
  }

  // COLLECTIONS PAGE INIT (PRODUK UNGGULAN)
  function initCollectionsPage() {
    const grid = document.getElementById('collectionsGrid');
    const pills = document.querySelectorAll('#collectionsFilterPills .filter-pill');
    if (!grid) return;

    function renderCollections() {
      const featured = PRODUCTS.filter((p) => p.featured);
      const list = state.filter === 'all' ? featured : featured.filter((p) => p.category === state.filter);
      grid.innerHTML = list.map(createProductCardHTML).join('');
    }

    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.filter = pill.getAttribute('data-filter');
        pills.forEach((btn) => btn.classList.toggle('is-active', btn === pill));
        renderCollections();
      });
    });

    bindProductGridEvents(grid);
    renderCollections();
  }

  // SHOP PAGE INIT (10 PRODUCTS PER CATEGORY + SEARCH)
  function initShopPage() {
    const container = document.getElementById('shopCatalogContainer');
    const pills = document.querySelectorAll('#shopFilterPills .filter-pill');
    const sortSelect = document.getElementById('sortSelect');
    const searchInput = document.getElementById('shopSearchInput');
    const clearBtn = document.getElementById('shopSearchClear');
    const countLabel = document.getElementById('shopResultsCount');

    const params = new URLSearchParams(window.location.search);
    const initialCat = params.get('category');
    if (initialCat && CATEGORIES.includes(initialCat)) {
      state.filter = initialCat;
    }

    function syncFilterPills() {
      pills.forEach((pill) => {
        pill.classList.toggle('is-active', pill.getAttribute('data-filter') === state.filter);
      });
    }

    function sortList(list) {
      const copy = [...list];
      if (state.sort === 'price-asc') copy.sort((a, b) => a.price - b.price);
      else if (state.sort === 'price-desc') copy.sort((a, b) => b.price - a.price);
      else if (state.sort === 'name-asc') copy.sort((a, b) => a.name.localeCompare(b.name));
      return copy;
    }

    function renderShop() {
      const q = state.searchQuery.trim().toLowerCase();
      if (clearBtn) clearBtn.hidden = q.length === 0;

      let filtered = state.filter === 'all'
        ? [...PRODUCTS]
        : PRODUCTS.filter((p) => p.category === state.filter);

      if (q) {
        filtered = filtered.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.category.toLowerCase().includes(q) ||
            p.subtitle.toLowerCase().includes(q) ||
            p.description.toLowerCase().includes(q)
        );
      }

      filtered = sortList(filtered);
      countLabel.textContent = `Showing ${filtered.length} product${filtered.length === 1 ? '' : 's'}`;

      if (filtered.length === 0) {
        container.innerHTML =
          '<div class="empty-state">No products match your search. Try another keyword or clear filters.</div>';
        return;
      }

      // When viewing All without a search query, group clearly into 4 sections of 10 products each
      if (state.filter === 'all' && !q) {
        container.innerHTML = CATEGORIES.map((cat) => {
          const groupItems = sortList(filtered.filter((p) => p.category === cat));
          return `
            <section class="category-group-block" aria-label="${cat} category">
              <div class="category-group-header">
                <h2>${cat}</h2>
                <span>${groupItems.length} Distinct Products</span>
              </div>
              <div class="products-grid">
                ${groupItems.map(createProductCardHTML).join('')}
              </div>
            </section>
          `;
        }).join('');
      } else {
        container.innerHTML = `
          <div class="products-grid">
            ${filtered.map(createProductCardHTML).join('')}
          </div>
        `;
      }
    }

    pills.forEach((pill) => {
      pill.addEventListener('click', () => {
        state.filter = pill.getAttribute('data-filter');
        syncFilterPills();
        renderShop();
      });
    });

    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        state.sort = e.target.value;
        renderShop();
      });
    }

    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        renderShop();
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.searchQuery = '';
        searchInput.value = '';
        renderShop();
        searchInput.focus();
      });
    }

    bindProductGridEvents(container);
    syncFilterPills();
    renderShop();
  }

  // CART LOGIC (SHARED ACROSS ALL PAGES)
  function addToCart(productId, qty = 1) {
    const product = PRODUCTS.find((p) => p.id === productId);
    if (!product) return;

    const existing = state.cart.find((item) => item.id === productId);
    if (existing) existing.qty += qty;
    else state.cart.push({ id: productId, qty });

    saveStorage('nestora_cart', state.cart);
    updateCartUI();
    showToast(`Added "${product.name}" to your bag`);
  }

  function updateCartQty(productId, delta) {
    const entry = state.cart.find((item) => item.id === productId);
    if (!entry) return;
    entry.qty += delta;
    if (entry.qty <= 0) {
      state.cart = state.cart.filter((item) => item.id !== productId);
    }
    saveStorage('nestora_cart', state.cart);
    updateCartUI();
  }

  function removeFromCart(productId) {
    state.cart = state.cart.filter((item) => item.id !== productId);
    saveStorage('nestora_cart', state.cart);
    updateCartUI();
  }

  function updateCartUI() {
    const badge = document.getElementById('cartBadge');
    const drawerCount = document.getElementById('drawerCartCount');
    const subtotalEl = document.getElementById('cartSubtotal');
    const shippingFill = document.getElementById('shippingFill');
    const shippingMsg = document.getElementById('shippingMessage');
    const container = document.getElementById('cartItemsContainer');
    if (!badge || !container) return;

    const totalCount = state.cart.reduce((sum, item) => sum + item.qty, 0);
    const subtotal = state.cart.reduce((sum, item) => {
      const p = PRODUCTS.find((prod) => prod.id === item.id);
      return sum + (p ? p.price * item.qty : 0);
    }, 0);

    badge.textContent = String(totalCount);
    drawerCount.textContent = String(totalCount);
    subtotalEl.textContent = formatPrice(subtotal);

    const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
    const progress = Math.min(100, (subtotal / FREE_SHIPPING_THRESHOLD) * 100);
    shippingFill.style.width = `${progress}%`;
    shippingMsg.innerHTML =
      remaining === 0
        ? 'You unlocked <strong>Complimentary Shipping</strong>!'
        : `Add <strong>${formatPrice(remaining)}</strong> more for complimentary shipping`;

    if (state.cart.length === 0) {
      container.innerHTML =
        '<div class="empty-state">Your bag is currently empty.<br/>Explore our curated home essentials to begin.</div>';
      return;
    }

    container.innerHTML = state.cart
      .map((item) => {
        const p = PRODUCTS.find((prod) => prod.id === item.id);
        if (!p) return '';
        return `
          <div class="cart-item">
            <img src="${p.image}" alt="${p.name}" class="cart-item-img" />
            <div class="cart-item-info">
              <div class="cart-item-top">
                <strong>${p.name}</strong>
                <button class="text-link-btn" type="button" data-cart-remove="${p.id}">Remove</button>
              </div>
              <div class="cart-item-bottom">
                <div class="qty-control">
                  <button type="button" data-cart-dec="${p.id}" aria-label="Decrease quantity">−</button>
                  <span>${item.qty}</span>
                  <button type="button" data-cart-inc="${p.id}" aria-label="Increase quantity">+</button>
                </div>
                <strong>${formatPrice(p.price * item.qty)}</strong>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  }

  function closeAllOverlays() {
    const backdrop = document.getElementById('drawerBackdrop');
    const cartDrawer = document.getElementById('cartDrawer');
    const qvModal = document.getElementById('quickViewModal');
    if (backdrop) backdrop.hidden = true;
    if (cartDrawer) cartDrawer.hidden = true;
    if (qvModal) qvModal.hidden = true;
  }

  function openCartDrawer() {
    closeAllOverlays();
    document.getElementById('drawerBackdrop').hidden = false;
    document.getElementById('cartDrawer').hidden = false;
  }

  function openQuickView(productId) {
    const p = PRODUCTS.find((prod) => prod.id === productId);
    const modal = document.getElementById('quickViewModal');
    const content = document.getElementById('quickViewContent');
    if (!p || !modal || !content) return;

    closeAllOverlays();
    content.innerHTML = `
      <div class="qv-img-wrap">
        <img src="${p.image}" alt="${p.name}" />
      </div>
      <div class="qv-details">
        <span class="product-cat">${p.category} · ${p.tag}</span>
        <h2 id="qvTitle">${p.name}</h2>
        <div class="qv-price">${formatPrice(p.price)}</div>
        <p class="qv-desc">${p.description}</p>
        <ul class="qv-specs">
          ${p.specs.map((s) => `<li>• ${s}</li>`).join('')}
        </ul>
        <button class="btn btn-primary btn-full" type="button" id="qvAddBtn">Add to Bag — ${formatPrice(p.price)}</button>
      </div>
    `;
    modal.hidden = false;
    document.getElementById('qvAddBtn').addEventListener('click', () => {
      addToCart(p.id);
      closeAllOverlays();
      openCartDrawer();
    });
  }

  function setupSharedModalsAndForms() {
    const openCartBtn = document.getElementById('openCartBtn');
    const closeCartBtn = document.getElementById('closeCartBtn');
    const backdrop = document.getElementById('drawerBackdrop');
    const cartItems = document.getElementById('cartItemsContainer');
    const checkoutBtn = document.getElementById('checkoutBtn');
    const qvModal = document.getElementById('quickViewModal');
    const closeQvBtn = document.getElementById('closeQuickViewBtn');

    if (openCartBtn) openCartBtn.addEventListener('click', openCartDrawer);
    if (closeCartBtn) closeCartBtn.addEventListener('click', closeAllOverlays);
    if (backdrop) backdrop.addEventListener('click', closeAllOverlays);
    if (closeQvBtn) closeQvBtn.addEventListener('click', closeAllOverlays);
    if (qvModal) {
      qvModal.addEventListener('click', (e) => {
        if (e.target === qvModal) closeAllOverlays();
      });
    }

    if (cartItems) {
      cartItems.addEventListener('click', (e) => {
        const dec = e.target.closest('[data-cart-dec]');
        const inc = e.target.closest('[data-cart-inc]');
        const rem = e.target.closest('[data-cart-remove]');
        if (dec) updateCartQty(dec.getAttribute('data-cart-dec'), -1);
        if (inc) updateCartQty(inc.getAttribute('data-cart-inc'), 1);
        if (rem) removeFromCart(rem.getAttribute('data-cart-remove'));
      });
    }

    if (checkoutBtn) {
      checkoutBtn.addEventListener('click', () => {
        if (state.cart.length === 0) {
          showToast('Add an item to your bag before checking out');
          return;
        }
        state.cart = [];
        saveStorage('nestora_cart', state.cart);
        updateCartUI();
        closeAllOverlays();
        showToast('Thank you! Your Nestora demo order has been placed.');
      });
    }

    const newsletterForm = document.getElementById('newsletterForm');
    if (newsletterForm) {
      newsletterForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('newsletterEmail');
        if (!input.value.trim()) return;
        showToast(`Subscribed ${input.value.trim()} to Nestora updates`);
        input.value = '';
      });
    }

    const contactForm = document.getElementById('contactForm');
    if (contactForm) {
      contactForm.addEventListener('submit', (e) => {
        e.preventDefault();
        showToast('Message received! Our Nestora studio team will reply shortly.');
        contactForm.reset();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllOverlays();
    });
  }

  // FALLING AUTUMN LEAVES ANIMATION
  function initFallingLeaves() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const leafSvgs = [
      // Maple / Autumn leaf
      '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16 2L18.8 8.6L25.4 7.2L22.5 13.4L29 15.8L22.8 19.3L24.6 24.4L17.4 22.1L16.8 30H15.2L14.6 22.1L7.4 24.4L9.2 19.3L3 15.8L9.5 13.4L6.6 7.2L13.2 8.6L16 2Z"/></svg>',
      // Oak / Oval botanical leaf
      '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path d="M16 3C10.5 7.5 7 13.5 7.5 19.5C7.9 23.8 11.2 26.8 15.2 27.3V30H16.8V27.3C20.8 26.8 24.1 23.8 24.5 19.5C25 13.5 21.5 7.5 16 3ZM16 8.2C18.7 11.4 20.1 15.1 19.8 18.8C19.6 21.4 18 23.3 16 24C14 23.3 12.4 21.4 12.2 18.8C11.9 15.1 13.3 11.4 16 8.2Z"/></svg>'
    ];
    const palette = ['#d47a45', '#c99252', '#e4b378', '#b85d32', '#f0c994'];
    const layer = document.createElement('div');
    layer.className = 'falling-leaves-layer';
    layer.setAttribute('aria-hidden', 'true');

    const leafCount = window.innerWidth < 640 ? 12 : 22;
    for (let i = 0; i < leafCount; i++) {
      const leaf = document.createElement('div');
      leaf.className = 'falling-leaf';

      const size = 16 + Math.round(Math.random() * 18);
      const startX = (Math.random() * 98).toFixed(2);
      const drift = (-70 + Math.random() * 140).toFixed(0);
      const fallDuration = (9 + Math.random() * 8).toFixed(2);
      const fallDelay = (-Math.random() * 16).toFixed(2);
      const swayDuration = (3.4 + Math.random() * 2.8).toFixed(2);
      const swayDelay = (-Math.random() * 4).toFixed(2);
      const opacity = (0.45 + Math.random() * 0.38).toFixed(2);
      const color = palette[i % palette.length];

      leaf.style.setProperty('--leaf-x', `${startX}%`);
      leaf.style.setProperty('--leaf-size', `${size}px`);
      leaf.style.setProperty('--leaf-drift', `${drift}px`);
      leaf.style.setProperty('--leaf-duration', `${fallDuration}s`);
      leaf.style.setProperty('--leaf-delay', `${fallDelay}s`);
      leaf.style.setProperty('--sway-duration', `${swayDuration}s`);
      leaf.style.setProperty('--sway-delay', `${swayDelay}s`);
      leaf.style.setProperty('--leaf-opacity', opacity);
      leaf.style.setProperty('--leaf-color', color);

      const inner = document.createElement('span');
      inner.className = 'falling-leaf-inner';
      inner.innerHTML = leafSvgs[i % leafSvgs.length];
      leaf.appendChild(inner);
      layer.appendChild(leaf);
    }

    document.body.appendChild(layer);
  }

  // SMOOTH MULTI-PAGE TRANSITIONS
  function initPageTransitions() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    window.addEventListener('pageshow', () => {
      document.body.classList.remove('is-page-leaving');
    });

    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }

      const link = e.target.closest('a[href]');
      if (!link) return;
      if (link.target && link.target !== '_self') return;
      if (link.hasAttribute('download')) return;

      const rawHref = link.getAttribute('href');
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) {
        return;
      }

      let targetUrl;
      try {
        targetUrl = new URL(link.href, window.location.href);
      } catch {
        return;
      }

      if (targetUrl.origin !== window.location.origin) return;
      if (
        targetUrl.pathname === window.location.pathname &&
        targetUrl.search === window.location.search &&
        targetUrl.hash
      ) {
        return;
      }

      e.preventDefault();
      document.body.classList.add('is-page-leaving');
      setTimeout(() => {
        window.location.href = targetUrl.href;
      }, 220);
    });
  }

  // BOOTSTRAP
  initPageTransitions();
  initFallingLeaves();
  setupNavigation();
  setupSharedModalsAndForms();
  updateCartUI();

  if (state.page === 'home') initHomePage();
  if (state.page === 'collections') initCollectionsPage();
  if (state.page === 'shop') initShopPage();
})();
