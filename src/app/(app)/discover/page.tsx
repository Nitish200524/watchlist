import Link from "next/link";
import { requireUser } from "@/lib/session";
import { getMetadataProvider } from "@/lib/metadata";
import { prisma } from "@/lib/prisma";
import { DiscoverCard } from "@/components/DiscoverCard";
import { DiscoverSearchInput } from "@/components/DiscoverSearchInput";
import { PosterRow } from "@/components/PosterCard";
import { Section, EmptyState } from "@/components/Section";

/** "★ 8.7 · 2008" under a poster, using only what the provider returned. */
function cardSubtitle(vote?: number, date?: string): string {
  const parts: string[] = [];
  if (vote) parts.push(`★ ${vote.toFixed(1)}`);
  if (date) parts.push(date.slice(0, 4));
  return parts.join(" · ");
}

export default async function DiscoverPage({ searchParams }: { searchParams: { q?: string; genre?: string } }) {
  await requireUser();
  const provider = getMetadataProvider();
  const query = searchParams.q?.trim() ?? "";
  const genreSlug = searchParams.genre;

  const genres: { id: string; name: string; slug: string }[] = provider.genres
    ? (await provider.genres()).map((g) => ({ id: g.slug, name: g.name, slug: g.slug }))
    : await prisma.genre.findMany({ orderBy: { name: "asc" } });

  let searchShows: Awaited<ReturnType<typeof provider.searchShows>> = [];
  let searchMovies: Awaited<ReturnType<typeof provider.searchMovies>> = [];
  if (query) {
    [searchShows, searchMovies] = await Promise.all([
      provider.searchShows({ query, limit: 24 }),
      provider.searchMovies({ query, limit: 24 }),
    ]);
  }

  const trending = await provider.trending();

  let genreShows: Awaited<ReturnType<typeof provider.searchShows>> = [];
  let genreMovies: Awaited<ReturnType<typeof provider.searchMovies>> = [];
  if (genreSlug && provider.byGenre) {
    ({ shows: genreShows, movies: genreMovies } = await provider.byGenre(genreSlug));
  }
  const shelves = !query && !genreSlug && provider.browse ? await provider.browse() : [];

  return (
    <div className="py-6 md:py-8">
      <div className="px-4 md:px-8 mb-6">
        <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight mb-4">Discover</h1>
        <DiscoverSearchInput defaultValue={query} />
        <div className="flex gap-2 overflow-x-auto mt-10 pb-3">
          <Link
            href="/discover"
            className={`shrink-0 px-3 py-1.5 rounded-full text-sm border transition-colors focus-ring ${
              !genreSlug ? "bg-brand-500 border-brand-500 text-white" : "border-border text-ink-muted"
            }`}
          >
            All Genres
          </Link>
          {genres.map((g) => (
            <Link
              key={g.id}
              href={`/discover?genre=${g.slug}`}
              className={`shrink-0 px-3 py-1.5 rounded-full text-sm border transition-colors focus-ring ${
                genreSlug === g.slug ? "bg-brand-500 border-brand-500 text-white" : "border-border text-ink-muted"
              }`}
            >
              {g.name}
            </Link>
          ))}
        </div>
      </div>

      {query && searchShows.length === 0 && searchMovies.length === 0 && (
        <Section title={`Results for "${query}"`}>
          <EmptyState title="No results" body="Try a different title, genre, or actor name." />
        </Section>
      )}

      {query && searchShows.length > 0 && (
        <Section title="Shows" eyebrow={`Results for "${query}"`}>
          <PosterRow>
            {searchShows.map((s) => (
              <DiscoverCard key={s.externalId} title={s.title} posterUrl={s.posterUrl} subtitle="Show" type="show" provider={s.provider} externalId={s.externalId} />
            ))}
          </PosterRow>
        </Section>
      )}

      {query && searchMovies.length > 0 && (
        <Section title="Movies" eyebrow={searchShows.length === 0 ? `Results for "${query}"` : undefined}>
          <PosterRow>
            {searchMovies.map((m) => (
              <DiscoverCard key={m.externalId} title={m.title} posterUrl={m.posterUrl} subtitle="Movie" type="movie" provider={m.provider} externalId={m.externalId} />
            ))}
          </PosterRow>
        </Section>
      )}

      {genreSlug && (genreShows.length > 0 || genreMovies.length > 0) && (
        <>
          {genreShows.length > 0 && (
            <Section title={`${genres.find((g) => g.slug === genreSlug)?.name ?? "Genre"} shows`}>
              <PosterRow>
                {genreShows.map((s) => (
                  <DiscoverCard key={s.externalId} title={s.title} posterUrl={s.posterUrl} subtitle={cardSubtitle(s.voteAverage, s.firstAirDate)} type="show" provider={s.provider} externalId={s.externalId} />
                ))}
              </PosterRow>
            </Section>
          )}
          {genreMovies.length > 0 && (
            <Section title={`${genres.find((g) => g.slug === genreSlug)?.name ?? "Genre"} movies`}>
              <PosterRow>
                {genreMovies.map((m) => (
                  <DiscoverCard key={m.externalId} title={m.title} posterUrl={m.posterUrl} subtitle={cardSubtitle(m.voteAverage, m.releaseDate)} type="movie" provider={m.provider} externalId={m.externalId} />
                ))}
              </PosterRow>
            </Section>
          )}
        </>
      )}

      {!query && !genreSlug && (
        <>
          <Section title="Trending Shows">
            <PosterRow>
              {trending.shows.map((s) => (
                <DiscoverCard key={s.externalId} title={s.title} posterUrl={s.posterUrl} subtitle={cardSubtitle(s.voteAverage, s.firstAirDate)} type="show" provider={s.provider} externalId={s.externalId} />
              ))}
            </PosterRow>
          </Section>
          <Section title="Trending Movies">
            <PosterRow>
              {trending.movies.map((m) => (
                <DiscoverCard key={m.externalId} title={m.title} posterUrl={m.posterUrl} subtitle={cardSubtitle(m.voteAverage, m.releaseDate)} type="movie" provider={m.provider} externalId={m.externalId} />
              ))}
            </PosterRow>
          </Section>
          {shelves.map((shelf) => (
            <Section key={shelf.title} title={shelf.title}>
              <PosterRow>
                {shelf.kind === "show"
                  ? shelf.items.map((s) => (
                      <DiscoverCard key={s.externalId} title={s.title} posterUrl={s.posterUrl} subtitle={cardSubtitle(s.voteAverage, s.firstAirDate)} type="show" provider={s.provider} externalId={s.externalId} />
                    ))
                  : shelf.items.map((m) => (
                      <DiscoverCard key={m.externalId} title={m.title} posterUrl={m.posterUrl} subtitle={cardSubtitle(m.voteAverage, m.releaseDate)} type="movie" provider={m.provider} externalId={m.externalId} />
                    ))}
              </PosterRow>
            </Section>
          ))}
        </>
      )}
    </div>
  );
}
