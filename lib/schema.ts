/** Dữ liệu có cấu trúc (schema.org) dùng chung cho các trang. Hàm thuần: chỉ nhận dữ kiện đã có trên trang, không thêm gì người đọc không thấy. */
type Site = { name: string; url: string };
export type Crumb = { name: string; path: string };

/** Đường dẫn phân cấp. Mục cuối là trang hiện tại. */
export function breadcrumbLd(site: Site, crumbs: Crumb[]) {
  return { "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${site.url}${c.path}` })) };
}

/** Trang và tổ chức đứng sau trang, kèm ô tìm kiếm của chính trang. Đặt một lần ở trang chủ mỗi ngôn ngữ. */
export function siteLd(site: Site, o: { locale: string; description: string; logo: string; searchPath: string }) {
  const org = { "@type": "Organization", "@id": `${site.url}/#organization`, name: site.name, url: site.url, logo: { "@type": "ImageObject", url: `${site.url}${o.logo}`, width: 512, height: 512 } };
  return {
    "@context": "https://schema.org",
    "@graph": [
      org,
      {
        "@type": "WebSite", "@id": `${site.url}/#website`, name: site.name, url: `${site.url}/${o.locale}`, inLanguage: o.locale, description: o.description, publisher: { "@id": org["@id"] },
        potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${site.url}${o.searchPath}?q={search_term_string}` }, "query-input": "required name=search_term_string" },
      },
    ],
  };
}

export function teamLd(site: Site, o: { name: string; path: string; /** Đúng những tên đang hiện trên trang. */ aliases?: string[]; crest?: string | null; venue?: string | null; league: Crumb }) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SportsTeam", name: o.name, sport: "Soccer", url: `${site.url}${o.path}`,
        ...(o.aliases?.length && { alternateName: o.aliases }),
        ...(o.crest && { logo: o.crest }),
        ...(o.venue && { location: { "@type": "StadiumOrArena", name: o.venue } }),
        memberOf: { "@type": "SportsOrganization", name: o.league.name, url: `${site.url}${o.league.path}` },
      },
    ],
  };
}

export function leagueLd(site: Site, o: { name: string; path: string; season: string; teams: { name: string; /** Đội chưa có trang riêng thì không khai địa chỉ. */ path?: string }[] }) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SportsOrganization", name: o.name, sport: "Soccer", url: `${site.url}${o.path}`, description: o.season,
        member: o.teams.map((t) => ({ "@type": "SportsTeam", name: t.name, ...(t.path && { url: `${site.url}${t.path}` }) })),
      },
    ],
  };
}

/** Một chuỗi số tài chính: bộ dữ liệu có nguồn, giai đoạn và lần cập nhật. Số mẫu thì không khai (gọi hàm này chỉ khi số đến từ cơ sở dữ liệu). */
export function datasetLd(site: Site, o: { name: string; description: string; path: string; sources: { name: string; url: string }[]; first: string; last: string; updated: string; unit: string }) {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Dataset", name: o.name, description: o.description, url: `${site.url}${o.path}`, temporalCoverage: `${o.first}/${o.last}`, dateModified: o.updated, variableMeasured: o.unit, isAccessibleForFree: true,
        creator: o.sources.map((s) => ({ "@type": "Organization", name: s.name, url: s.url })),
        publisher: { "@type": "Organization", name: site.name, url: site.url },
      },
    ],
  };
}

/** Cả bộ thuật ngữ, mỗi mục một định nghĩa ngắn đúng như trên trang. */
export function termSetLd(site: Site, o: { name: string; description: string; path: string; locale: string; terms: { name: string; short: string; path: string }[] }) {
  return {
    "@context": "https://schema.org", "@type": "DefinedTermSet", name: `${site.name}: ${o.name}`, description: o.description, url: `${site.url}${o.path}`, inLanguage: o.locale,
    hasDefinedTerm: o.terms.map((t) => ({ "@type": "DefinedTerm", name: t.name, description: t.short, url: `${site.url}${t.path}` })),
  };
}
