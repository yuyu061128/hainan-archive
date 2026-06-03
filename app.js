const PAGE_SIZE = 12;
const records = window.LITERATURE_RECORDS || [];
const meta = window.LITERATURE_META || { total: 0, years: [], languages: [], topics: [] };
const dataLoadFailed = !Array.isArray(window.LITERATURE_RECORDS) || records.length === 0;

const state = {
    query: "",
    year: "",
    language: "",
    topic: "",
    sort: "relevance",
    page: 1,
};

const elements = {
    heroSearchForm: document.querySelector("#heroSearchForm"),
    heroSearch: document.querySelector("#heroSearch"),
    inlineSearch: document.querySelector("#inlineSearch"),
    yearFilter: document.querySelector("#yearFilter"),
    languageFilter: document.querySelector("#languageFilter"),
    topicFilter: document.querySelector("#topicFilter"),
    sortOrder: document.querySelector("#sortOrder"),
    clearFilters: document.querySelector("#clearFilters"),
    totalCount: document.querySelector("#totalCount"),
    resultCount: document.querySelector("#resultCount"),
    activeFilters: document.querySelector("#activeFilters"),
    results: document.querySelector("#results"),
    emptyState: document.querySelector("#emptyState"),
    pagination: document.querySelector("#pagination"),
    detailsDialog: document.querySelector("#detailsDialog"),
    dialogContent: document.querySelector("#dialogContent"),
    closeDialog: document.querySelector("#closeDialog"),
};

const searchIndexes = records.map((record) => normalize([
    record.title,
    record.author,
    record.journal,
    record.citation,
    record.year,
    record.theory,
    record.summary,
    record.topics.join(" "),
    record.language,
    record.publisher,
].join(" ")));
const compactSearchIndexes = searchIndexes.map((value) => compact(value));

function normalize(value) {
    return String(value || "").toLocaleLowerCase().replace(/\s+/g, " ").trim();
}

function compact(value) {
    return normalize(value).replace(/[\s,，.。;；:：、·'"“”‘’()（）[\]【】《》<>_\-—]+/g, "");
}

function getQueryInfo(value) {
    const raw = normalize(value);
    const terms = raw.split(/[\s,，;；、]+/).filter(Boolean);
    return {
        raw,
        terms,
        compact: compact(raw),
    };
}

function textMatchesQuery(index, queryInfo) {
    if (!queryInfo.raw) {
        return true;
    }

    const text = searchIndexes[index];
    const compactText = compactSearchIndexes[index];

    if (text.includes(queryInfo.raw) || compactText.includes(queryInfo.compact)) {
        return true;
    }

    return queryInfo.terms.every((term) => text.includes(term) || compactText.includes(compact(term)));
}

function escapeHtml(value) {
    return String(value || "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");
}

function truncate(value, maxLength) {
    const text = String(value || "");
    return text.length > maxLength ? `${text.slice(0, maxLength).trim()}…` : text;
}

function fillSelect(select, items, allLabel, maxItems = Infinity) {
    select.innerHTML = `<option value="">${allLabel}</option>`;
    items.slice(0, maxItems).forEach(([value, count]) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = `${value} (${count})`;
        select.append(option);
    });
}

function scoreRecord(record, queryInfo, index) {
    if (!queryInfo.raw) {
        return 0;
    }

    let score = 0;
    const title = normalize(record.title);
    const author = normalize(record.author);
    const topics = normalize(record.topics.join(" "));
    const compactTitle = compact(title);
    const compactAuthor = compact(author);
    const compactTopics = compact(topics);

    if (title.includes(queryInfo.raw) || compactTitle.includes(queryInfo.compact)) score += 10;
    if (author.includes(queryInfo.raw) || compactAuthor.includes(queryInfo.compact)) score += 6;
    if (topics.includes(queryInfo.raw) || compactTopics.includes(queryInfo.compact)) score += 5;
    if (searchIndexes[index].includes(queryInfo.raw) || compactSearchIndexes[index].includes(queryInfo.compact)) score += 1;

    queryInfo.terms.forEach((term) => {
        const compactTerm = compact(term);
        if (title.includes(term) || compactTitle.includes(compactTerm)) score += 2;
        if (topics.includes(term) || compactTopics.includes(compactTerm)) score += 1;
    });

    return score;
}

function getFilteredRecords() {
    const queryInfo = getQueryInfo(state.query);
    const filtered = [];

    records.forEach((record, index) => {
        if (!textMatchesQuery(index, queryInfo)) return;
        if (state.year && record.year !== state.year) return;
        if (state.language && record.language !== state.language) return;
        if (state.topic && !record.topics.includes(state.topic)) return;
        filtered.push({ record, score: scoreRecord(record, queryInfo, index) });
    });

    filtered.sort((left, right) => {
        if (state.sort === "year-desc") {
            return String(right.record.year).localeCompare(String(left.record.year)) || left.record.title.localeCompare(right.record.title);
        }
        if (state.sort === "year-asc") {
            return String(left.record.year).localeCompare(String(right.record.year)) || left.record.title.localeCompare(right.record.title);
        }
        if (state.sort === "title") {
            return left.record.title.localeCompare(right.record.title);
        }
        return right.score - left.score || String(right.record.year).localeCompare(String(left.record.year));
    });

    return filtered.map((item) => item.record);
}

function renderTopics(topics, limit = 4) {
    return topics.slice(0, limit).map((topic) => `<span class="topic-chip">${escapeHtml(topic)}</span>`).join("");
}

function renderResults(filteredRecords) {
    const start = (state.page - 1) * PAGE_SIZE;
    const pageRecords = filteredRecords.slice(start, start + PAGE_SIZE);

    elements.results.innerHTML = pageRecords.map((record) => `
        <article class="result-item">
            <div class="result-meta">
                ${record.year ? `<span class="result-year">${escapeHtml(record.year)}</span>` : ""}
                ${record.language ? `<span>${escapeHtml(record.language)}</span>` : ""}
                ${record.journal ? `<span>${escapeHtml(truncate(record.journal, 82))}</span>` : ""}
            </div>
            <h3><button type="button" data-details-id="${record.id}">${escapeHtml(record.title)}</button></h3>
            ${record.author ? `<p class="result-author">${escapeHtml(record.author)}</p>` : ""}
            ${record.summary ? `<p class="result-summary">${escapeHtml(record.summary)}</p>` : ""}
            ${record.topics.length ? `<div class="topic-row">${renderTopics(record.topics)}</div>` : ""}
            <div class="result-actions">
                <button type="button" data-details-id="${record.id}">查看详情</button>
                ${record.url ? `<a href="${escapeHtml(record.url)}" target="_blank" rel="noopener noreferrer">访问原文</a>` : ""}
            </div>
        </article>
    `).join("");

    elements.results.querySelectorAll("[data-details-id]").forEach((button) => {
        button.addEventListener("click", () => openDetails(Number(button.dataset.detailsId)));
    });
}

function renderPagination(totalRecords) {
    const totalPages = Math.ceil(totalRecords / PAGE_SIZE);
    if (totalPages <= 1) {
        elements.pagination.innerHTML = "";
        return;
    }

    const pages = [];
    const start = Math.max(1, state.page - 2);
    const end = Math.min(totalPages, state.page + 2);

    pages.push(`<button class="page-button" type="button" data-page="${state.page - 1}" ${state.page === 1 ? "disabled" : ""} aria-label="上一页">‹</button>`);
    if (start > 1) pages.push(`<button class="page-button" type="button" data-page="1">1</button>`);
    if (start > 2) pages.push(`<button class="page-button" type="button" disabled>…</button>`);
    for (let page = start; page <= end; page += 1) {
        pages.push(`<button class="page-button ${page === state.page ? "active" : ""}" type="button" data-page="${page}">${page}</button>`);
    }
    if (end < totalPages - 1) pages.push(`<button class="page-button" type="button" disabled>…</button>`);
    if (end < totalPages) pages.push(`<button class="page-button" type="button" data-page="${totalPages}">${totalPages}</button>`);
    pages.push(`<button class="page-button" type="button" data-page="${state.page + 1}" ${state.page === totalPages ? "disabled" : ""} aria-label="下一页">›</button>`);

    elements.pagination.innerHTML = pages.join("");
    elements.pagination.querySelectorAll("[data-page]").forEach((button) => {
        button.addEventListener("click", () => {
            state.page = Number(button.dataset.page);
            render();
            document.querySelector(".results-panel").scrollIntoView({ behavior: "smooth", block: "start" });
        });
    });
}

function renderActiveFilters() {
    const filters = [
        ["关键词", state.query],
        ["年份", state.year],
        ["语言", state.language],
        ["主题", state.topic],
    ].filter(([, value]) => value);

    elements.activeFilters.innerHTML = filters
        .map(([label, value]) => `<span class="filter-chip">${escapeHtml(label)}：${escapeHtml(value)}</span>`)
        .join("");
}

function render() {
    if (dataLoadFailed) {
        elements.totalCount.textContent = "0";
        elements.resultCount.textContent = "0";
        elements.results.innerHTML = "";
        elements.pagination.innerHTML = "";
        elements.activeFilters.innerHTML = "";
        elements.emptyState.hidden = false;
        elements.emptyState.innerHTML = `
            <h3>数据文件没有加载成功</h3>
            <p>请刷新页面，或换成 Chrome / Edge / Safari 打开。不要使用微信内置浏览器。</p>
        `;
        return;
    }

    const filteredRecords = getFilteredRecords();
    const totalPages = Math.max(1, Math.ceil(filteredRecords.length / PAGE_SIZE));
    state.page = Math.min(state.page, totalPages);

    elements.totalCount.textContent = meta.total.toLocaleString("zh-CN");
    elements.resultCount.textContent = filteredRecords.length.toLocaleString("zh-CN");
    elements.emptyState.hidden = filteredRecords.length !== 0;

    renderActiveFilters();
    renderResults(filteredRecords);
    renderPagination(filteredRecords.length);
}

function detailItem(label, value) {
    return value ? `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>` : "";
}

function detailSection(label, value) {
    return value ? `<section class="detail-section"><h3>${escapeHtml(label)}</h3><p>${escapeHtml(value)}</p></section>` : "";
}

function openDetails(id) {
    const record = records.find((item) => item.id === id);
    if (!record) return;

    elements.dialogContent.innerHTML = `
        <div class="details-body">
            <h2>${escapeHtml(record.title)}</h2>
            ${record.topics.length ? `<div class="topic-row">${renderTopics(record.topics, 10)}</div>` : ""}
            <dl class="detail-grid">
                ${detailItem("作者", record.author)}
                ${detailItem("出版年份", record.year)}
                ${detailItem("期刊 / 来源", record.journal)}
                ${detailItem("语言", record.language)}
                ${detailItem("卷号与页码", record.citation)}
                ${detailItem("出版者", record.publisher)}
                ${detailItem("标识符", record.identifier)}
                ${detailItem("数据库来源", record.source)}
            </dl>
            ${detailSection("核心理论 / 主题", record.theory)}
            ${detailSection("摘要 / 资料说明", record.summary)}
            ${record.url ? `<a class="source-link" href="${escapeHtml(record.url)}" target="_blank" rel="noopener noreferrer">访问原文页面</a>` : ""}
        </div>
    `;

    elements.detailsDialog.showModal();
}

function syncSearch(value) {
    state.query = value.trim();
    state.page = 1;
    elements.heroSearch.value = value;
    elements.inlineSearch.value = value;
    render();
}

function resetFilters() {
    Object.assign(state, { query: "", year: "", language: "", topic: "", sort: "relevance", page: 1 });
    elements.heroSearch.value = "";
    elements.inlineSearch.value = "";
    elements.yearFilter.value = "";
    elements.languageFilter.value = "";
    elements.topicFilter.value = "";
    elements.sortOrder.value = "relevance";
    render();
}

elements.heroSearchForm.addEventListener("submit", (event) => {
    event.preventDefault();
    syncSearch(elements.heroSearch.value);
    document.querySelector(".archive-layout").scrollIntoView({ behavior: "smooth", block: "start" });
});

elements.inlineSearch.addEventListener("input", () => syncSearch(elements.inlineSearch.value));
elements.yearFilter.addEventListener("change", () => {
    state.year = elements.yearFilter.value;
    state.page = 1;
    render();
});
elements.languageFilter.addEventListener("change", () => {
    state.language = elements.languageFilter.value;
    state.page = 1;
    render();
});
elements.topicFilter.addEventListener("change", () => {
    state.topic = elements.topicFilter.value;
    state.page = 1;
    render();
});
elements.sortOrder.addEventListener("change", () => {
    state.sort = elements.sortOrder.value;
    state.page = 1;
    render();
});
elements.clearFilters.addEventListener("click", resetFilters);
elements.closeDialog.addEventListener("click", () => elements.detailsDialog.close());
elements.detailsDialog.addEventListener("click", (event) => {
    if (event.target === elements.detailsDialog) elements.detailsDialog.close();
});

fillSelect(elements.yearFilter, meta.years, "全部年份");
fillSelect(elements.languageFilter, meta.languages, "全部语言");
fillSelect(elements.topicFilter, meta.topics, "全部主题", 60);
render();
