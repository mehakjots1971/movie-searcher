/**
 * CineSearch - Movie Search Application
 * Features: OMDb API Integration, Search, Pagination, Modal Details, Favorites (localStorage)
 */

// =========================================================================
// Configuration & State
// =========================================================================
let API_KEY = ""; // Will be fetched from the backend server
const BASE_URL = "https://www.omdbapi.com/";

const state = {
  searchQuery: "",
  currentPage: 1,
  totalPages: 1,
  totalResults: 0,
  isViewingFavorites: false,
  favorites: JSON.parse(localStorage.getItem("cinesearch_favorites")) || [],
};

// =========================================================================
// DOM Elements
// =========================================================================
const UI = {
  // Nav & Header
  toggleFavsBtn: document.getElementById("toggle-favorites-btn"),
  toggleFavsText: document.querySelector("#toggle-favorites-btn .btn-text"),

  // Search Area
  searchForm: document.getElementById("search-form"),
  searchInput: document.getElementById("search-input"),
  clearSearchBtn: document.getElementById("clear-search-btn"),
  filtersContainer: document.getElementById("filters-container"),
  resultsCount: document.getElementById("results-count"),
  currentQueryDisplay: document.getElementById("current-query-display"),

  // Content Area
  movieGrid: document.getElementById("movie-grid"),
  loadingSpinner: document.getElementById("loading-spinner"),
  messageContainer: document.getElementById("message-container"),

  // Pagination
  paginationContainer: document.getElementById("pagination-container"),
  prevBtn: document.getElementById("prev-btn"),
  nextBtn: document.getElementById("next-btn"),
  currentPageSpan: document.getElementById("current-page"),
  totalPagesSpan: document.getElementById("total-pages"),

  // Modal
  modalOverlay: document.getElementById("movie-modal"),
  closeModalBtn: document.getElementById("close-modal-btn"),
  modalBodyContent: document.getElementById("modal-body-content"),
  modalLoader: document.getElementById("modal-loader"),

  // Toast
  toastContainer: document.getElementById("toast-container"),
};

// =========================================================================
// Initialization
// =========================================================================
function init() {
  setupEventListeners();
  fetchApiKeyAndStart();
}

async function fetchApiKeyAndStart() {
  try {
    const response = await fetch("/api/key");
    const data = await response.json();

    if (data.apiKey) {
      API_KEY = data.apiKey;
      showWelcomeState();
    } else {
      showErrorState(
        "Initialization Error",
        "API Key not found on the server.",
      );
    }
  } catch (error) {
    showErrorState(
      "Connection Error",
      "Could not connect to the backend server to retrieve configuration. Ensure the server is running.",
    );
    console.error("Error fetching API key:", error);
  }
}

function setupEventListeners() {
  // Search Form
  UI.searchForm.addEventListener("submit", handleSearchSubmit);

  // Clear Input
  UI.searchInput.addEventListener("input", () => {
    UI.clearSearchBtn.classList.toggle(
      "hidden",
      UI.searchInput.value.length === 0,
    );
  });

  UI.clearSearchBtn.addEventListener("click", () => {
    UI.searchInput.value = "";
    UI.clearSearchBtn.classList.add("hidden");
    UI.searchInput.focus();
  });

  // Pagination
  UI.prevBtn.addEventListener("click", () => changePage(-1));
  UI.nextBtn.addEventListener("click", () => changePage(1));

  // Modal
  UI.closeModalBtn.addEventListener("click", closeModal);
  UI.modalOverlay.addEventListener("click", (e) => {
    if (e.target === UI.modalOverlay) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !UI.modalOverlay.classList.contains("hidden")) {
      closeModal();
    }
  });

  // Favorites Toggle
  UI.toggleFavsBtn.addEventListener("click", toggleFavoritesView);
}

// =========================================================================
// API Fetching & Logic
// =========================================================================

/**
 * Validates API key and fetches movies list from OMDb
 */
async function fetchMovies(query, page = 1) {
  if (!API_KEY || API_KEY === "YOUR_API_KEY_HERE") {
    showErrorState(
      "API Key Required",
      "Please configure your OMDb API key in script.js to start searching.",
    );
    return null;
  }

  try {
    setLoadingState(true);
    const url = `${BASE_URL}?s=${encodeURIComponent(query)}&page=${page}&apikey=${API_KEY}`;
    const response = await fetch(url);
    const data = await response.json();

    if (data.Response === "False") {
      throw new Error(data.Error);
    }

    return data;
  } catch (error) {
    showErrorState(
      "Search Failed",
      error.message || "Unable to connect to the movie database.",
    );
    return null;
  } finally {
    setLoadingState(false);
  }
}

/**
 * Fetches detailed information for a specific movie by ID
 */
async function fetchMovieDetails(imdbID) {
  try {
    const url = `${BASE_URL}?i=${imdbID}&plot=full&apikey=${API_KEY}`;
    const response = await fetch(url);
    const data = await response.json();

    if (data.Response === "False") {
      throw new Error(data.Error);
    }
    return data;
  } catch (error) {
    showToast("Failed to load movie details", "error");
    return null;
  }
}

// =========================================================================
// Event Handlers
// =========================================================================

async function handleSearchSubmit(e) {
  e.preventDefault();
  const query = UI.searchInput.value.trim();
  if (!query) return;

  // Reset state for new search
  state.searchQuery = query;
  state.currentPage = 1;
  state.isViewingFavorites = false;
  updateFavToggleUI();

  await loadAndDisplayMovies();
}

async function changePage(direction) {
  const newPage = state.currentPage + direction;
  if (newPage < 1 || newPage > state.totalPages) return;

  state.currentPage = newPage;
  // Scroll to top of grid smoothly
  UI.movieGrid.scrollIntoView({ behavior: "smooth", block: "start" });
  await loadAndDisplayMovies();
}

async function loadAndDisplayMovies() {
  clearUI();
  updateFiltersUI();

  const data = await fetchMovies(state.searchQuery, state.currentPage);

  if (data && data.Search) {
    state.totalResults = parseInt(data.totalResults);
    state.totalPages = Math.ceil(state.totalResults / 10); // OMDb returns 10 per page

    renderMovieCards(data.Search);
    renderPagination();
  }
}

// =========================================================================
// Rendering UI
// =========================================================================

/**
 * Renders movie cards into the grid
 * @param {Array} movies - Array of movie objects
 */
function renderMovieCards(movies) {
  UI.movieGrid.innerHTML = "";

  // Sort movies if we are in favorites view to show newest added first
  const itemsToRender = state.isViewingFavorites
    ? [...movies].reverse()
    : movies;

  itemsToRender.forEach((movie) => {
    const card = document.createElement("article");
    card.className = "movie-card";
    card.dataset.id = movie.imdbID;

    const isFav = isFavorite(movie.imdbID);
    const favClass = isFav ? "active" : "";
    const favIcon = isFav ? "fa-solid text-red-500" : "fa-regular";

    // Handle missing posters
    const posterHTML =
      movie.Poster !== "N/A"
        ? `<img src="${movie.Poster}" alt="${movie.Title}" class="card-poster" loading="lazy">`
        : `<div class="card-poster poster-fallback"><i class="fa-solid fa-film"></i></div>`;

    card.innerHTML = `
            ${posterHTML}
            <button class="fav-btn ${favClass}" data-id="${movie.imdbID}" aria-label="Toggle Favorite" title="Add to Favorites">
                <i class="${favIcon} fa-heart"></i>
            </button>
            <div class="card-content">
                <h3 class="card-title" title="${movie.Title}">${movie.Title}</h3>
                <div class="card-meta">
                    <span class="card-year"><i class="fa-regular fa-calendar"></i> ${movie.Year}</span>
                    <span class="card-type">${movie.Type}</span>
                </div>
            </div>
        `;

    // Card Click opens modal
    card.addEventListener("click", (e) => {
      // Prevent modal open if clicked on favorite button
      if (e.target.closest(".fav-btn")) return;
      openModal(movie.imdbID);
    });

    // Favorite Button Click
    const favBtn = card.querySelector(".fav-btn");
    favBtn.addEventListener("click", (e) => {
      toggleFavoriteStatus(movie, favBtn);
    });

    UI.movieGrid.appendChild(card);
  });

  UI.movieGrid.classList.remove("hidden");
}

/**
 * Controls pagination visibility and state
 */
function renderPagination() {
  if (state.totalPages <= 1 || state.isViewingFavorites) {
    UI.paginationContainer.classList.add("hidden");
    return;
  }

  UI.currentPageSpan.textContent = state.currentPage;
  UI.totalPagesSpan.textContent = state.totalPages;

  UI.prevBtn.disabled = state.currentPage === 1;
  UI.nextBtn.disabled = state.currentPage === state.totalPages;

  UI.paginationContainer.classList.remove("hidden");
}

/**
 * Updates search context info (e.g. "Showing results for...")
 */
function updateFiltersUI() {
  if (state.isViewingFavorites) {
    UI.filtersContainer.classList.remove("hidden");
    UI.resultsCount.innerHTML = `Showing <span class="highlight">${state.favorites.length}</span> favorite movies`;
    return;
  }

  if (state.searchQuery) {
    UI.filtersContainer.classList.remove("hidden");
    UI.currentQueryDisplay.textContent = `"${state.searchQuery}"`;
  } else {
    UI.filtersContainer.classList.add("hidden");
  }
}

// =========================================================================
// UI State Management (Loading, Errors, Empty)
// =========================================================================

function clearUI() {
  UI.movieGrid.innerHTML = "";
  UI.messageContainer.innerHTML = "";
  UI.messageContainer.classList.add("hidden");
  UI.paginationContainer.classList.add("hidden");
}

function setLoadingState(isLoading) {
  if (isLoading) {
    clearUI();
    UI.loadingSpinner.classList.remove("hidden");
  } else {
    UI.loadingSpinner.classList.add("hidden");
  }
}

function showWelcomeState() {
  clearUI();
  UI.messageContainer.innerHTML = `
        <i class="fa-solid fa-popcorn message-icon"></i>
        <h2 class="message-title">Welcome to CineSearch</h2>
        <p class="message-text">Search for any movie, series, or episode using the search bar above to begin your cinematic journey.</p>
    `;
  UI.messageContainer.classList.remove("hidden");
}

function showErrorState(title, message) {
  clearUI();
  UI.messageContainer.innerHTML = `
        <i class="fa-solid fa-circle-exclamation message-icon text-red-500"></i>
        <h2 class="message-title">${title}</h2>
        <p class="message-text">${message}</p>
    `;
  UI.messageContainer.classList.remove("hidden");
}

function showEmptyFavoritesState() {
  clearUI();
  UI.messageContainer.innerHTML = `
        <i class="fa-regular fa-face-frown-open message-icon"></i>
        <h2 class="message-title">No favorites yet</h2>
        <p class="message-text">Your curated list is empty. Search for movies and click the heart icon to add them here.</p>
        <button class="btn btn-primary mt-4" style="margin-top: 20px;" onclick="document.getElementById('toggle-favorites-btn').click(); document.getElementById('search-input').focus();">Start Searching</button>
    `;
  UI.messageContainer.classList.remove("hidden");
}

// =========================================================================
// Modal Functions
// =========================================================================

async function openModal(imdbID) {
  // Show overlay and loader
  UI.modalOverlay.classList.remove("hidden");
  UI.modalBodyContent.innerHTML = `<div id="modal-loader" class="spinner-container"><div class="loader"></div></div>`;

  // Prevent body scrolling
  document.body.style.overflow = "hidden";

  const movieDetails = await fetchMovieDetails(imdbID);

  if (movieDetails) {
    renderModalContent(movieDetails);
  } else {
    UI.modalBodyContent.innerHTML = `
            <div class="message-container border-none" style="padding: 2rem 0;">
                <p>Unable to load details. Please try again later.</p>
            </div>`;
  }
}

function renderModalContent(movie) {
  const posterHTML =
    movie.Poster !== "N/A"
      ? `<img src="${movie.Poster}" alt="${movie.Title}" class="modal-poster">`
      : `<div class="modal-poster poster-fallback" style="aspect-ratio: 2/3;"><i class="fa-solid fa-film text-4xl"></i></div>`;

  // Process ratings
  let ratingHTML = `<span class="rating" title="IMDb Rating"><i class="fa-solid fa-star"></i> ${movie.imdbRating !== "N/A" ? movie.imdbRating : "--"}</span>`;

  // Check if Rotten Tomatoes exists
  const rtRating = movie.Ratings?.find((r) => r.Source === "Rotten Tomatoes");
  if (rtRating) {
    ratingHTML += `<span class="badge" title="Rotten Tomatoes"><i class="fa-solid fa-apple-whole text-red-500"></i> ${rtRating.Value}</span>`;
  }

  const html = `
        <div class="movie-details">
            <div class="modal-poster-wrapper">
                ${posterHTML}
            </div>
            <div class="modal-info">
                <div class="modal-header-info">
                    <h2 class="modal-title">${movie.Title}</h2>
                    <div class="modal-meta">
                        <span class="badge">${movie.Year}</span>
                        <span class="badge">${movie.Rated}</span>
                        <span class="badge"><i class="fa-regular fa-clock"></i> ${movie.Runtime}</span>
                        <span class="badge">${movie.Genre}</span>
                    </div>
                </div>
                
                <p class="modal-plot">${movie.Plot}</p>
                
                <div class="modal-credits mt-4">
                    <div class="credit-item">
                        <span class="credit-label">Director:</span>
                        <span class="credit-value">${movie.Director}</span>
                    </div>
                    <div class="credit-item">
                        <span class="credit-label">Writers:</span>
                        <span class="credit-value">${movie.Writer}</span>
                    </div>
                    <div class="credit-item">
                        <span class="credit-label">Cast:</span>
                        <span class="credit-value">${movie.Actors}</span>
                    </div>
                    <div class="credit-item" style="border:none; margin-top: 0.5rem;">
                        ${ratingHTML}
                    </div>
                </div>
            </div>
        </div>
    `;

  UI.modalBodyContent.innerHTML = html;
}

function closeModal() {
  UI.modalOverlay.classList.add("hidden");
  document.body.style.overflow = ""; // Restore scrolling
  // Short delay to allow animation to clear before deleting content
  setTimeout(() => {
    UI.modalBodyContent.innerHTML = "";
  }, 300);
}

// =========================================================================
// Favorites Logic (localStorage)
// =========================================================================

function toggleFavoritesView() {
  state.isViewingFavorites = !state.isViewingFavorites;
  updateFavToggleUI();

  if (state.isViewingFavorites) {
    // Save current active search view before switching
    state.previousQuery = state.searchQuery;

    // Clear search input temporarily
    UI.searchInput.value = "";
    UI.clearSearchBtn.classList.add("hidden");
    state.searchQuery = "";

    displayFavorites();
  } else {
    // Switch back to search view
    state.searchQuery = state.previousQuery || "";
    UI.searchInput.value = state.searchQuery;
    if (state.searchQuery) {
      UI.clearSearchBtn.classList.remove("hidden");
      loadAndDisplayMovies();
    } else {
      showWelcomeState();
    }
  }
}

function updateFavToggleUI() {
  if (state.isViewingFavorites) {
    UI.toggleFavsBtn.classList.remove("btn-outline");
    UI.toggleFavsBtn.classList.add("btn-primary");
    UI.toggleFavsText.textContent = "Back to Search";
  } else {
    UI.toggleFavsBtn.classList.remove("btn-primary");
    UI.toggleFavsBtn.classList.add("btn-outline");
    UI.toggleFavsText.textContent = "My Favorites";
  }
}

function displayFavorites() {
  updateFiltersUI();

  if (state.favorites.length === 0) {
    showEmptyFavoritesState();
    return;
  }

  clearUI();
  renderMovieCards(state.favorites);
}

function toggleFavoriteStatus(movieData, btnElement) {
  const isFav = isFavorite(movieData.imdbID);

  if (isFav) {
    removeFavorite(movieData.imdbID);
    btnElement.classList.remove("active");
    btnElement.querySelector("i").className = "fa-regular fa-heart";
    showToast(`Removed from favorites`, "remove");

    // If currently viewing favorites, re-render to instantly remove card
    if (state.isViewingFavorites) {
      displayFavorites();
    }
  } else {
    addFavorite(movieData);
    btnElement.classList.add("active");
    btnElement.querySelector("i").className = "fa-solid text-red-500 fa-heart";
    showToast(`Added to favorites`);
  }
}

function isFavorite(id) {
  return state.favorites.some((fav) => fav.imdbID === id);
}

function addFavorite(movie) {
  // Only store necessary short profile info for grid rendering to save space
  const miniProfile = {
    imdbID: movie.imdbID,
    Title: movie.Title,
    Year: movie.Year,
    Type: movie.Type,
    Poster: movie.Poster,
    dateAdded: new Date().getTime(),
  };
  state.favorites.push(miniProfile);
  saveFavorites();
}

function removeFavorite(id) {
  state.favorites = state.favorites.filter((fav) => fav.imdbID !== id);
  saveFavorites();
}

function saveFavorites() {
  localStorage.setItem("cinesearch_favorites", JSON.stringify(state.favorites));
}

// =========================================================================
// Toast Notification System
// =========================================================================

function showToast(message, type = "add") {
  const toast = document.createElement("div");
  toast.className = `toast ${type === "remove" ? "remove" : ""}`;

  const icon =
    type === "remove"
      ? '<i class="fa-solid fa-heart-crack text-red-500"></i>'
      : '<i class="fa-solid fa-heart text-red-500"></i>';

  toast.innerHTML = `${icon} <span>${message}</span>`;

  UI.toastContainer.appendChild(toast);

  // Animate in
  setTimeout(() => toast.classList.add("show"), 10);

  // Remove after delay
  setTimeout(() => {
    toast.classList.remove("show");
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// Start App
document.addEventListener("DOMContentLoaded", init);
