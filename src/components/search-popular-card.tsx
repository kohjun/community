import { Flame } from "lucide-react";
import Link from "next/link";
import { searchHref } from "@/domain/search";
import type { SearchSuggestionsResponse } from "@/domain/search-trends";

export function SearchPopularCard({ popular }: Pick<SearchSuggestionsResponse, "popular">) {
  return (
    <section
      className="unified-search-trends__card unified-search-keywords"
      aria-label="실시간 인기 검색어"
    >
      <div className="unified-search-trends__head">
        <h2>
          <Flame size={16} aria-hidden="true" />
          실시간 인기 검색어
        </h2>
      </div>
      {popular.length ? (
        <ol className="unified-search-popular-grid">
          {popular.slice(0, 8).map((item, index) => (
            <li key={item.keyword}>
              <Link href={searchHref({ q: item.keyword, type: "all", page: 1 })}>
                <span className={index < 3 ? "sl-search-rank is-top" : "sl-search-rank"}>
                  {index + 1}
                </span>
                <strong>{item.keyword}</strong>
                {item.badge && <em className="sl-search-badge">{item.badge}</em>}
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p>아직 집계된 검색어가 없어요.</p>
      )}
    </section>
  );
}
