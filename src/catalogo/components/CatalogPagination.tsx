import { catalogHref, pageWindow, type CatalogSearchParams } from "@/shared/lib/catalog-pagination";

interface CatalogPaginationProps {
  pathname: string;
  params: CatalogSearchParams;
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
}

export function CatalogPagination({ pathname, params, page, totalPages, totalItems, pageSize }: CatalogPaginationProps) {
  if (totalItems === 0) return null;

  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, totalItems);
  const pages = pageWindow(page, totalPages);

  return (
    <div className="flex flex-col gap-4 border-t border-outline-variant pt-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-on-surface-variant" aria-live="polite">
        Mostrando {first}–{last} de {totalItems} productos. Página {page} de {totalPages}.
      </p>
      {totalPages > 1 && (
        <nav aria-label="Paginación del catálogo" className="flex flex-wrap items-center gap-2">
          {page > 1 ? (
            <a className="min-h-11 rounded border border-outline-variant px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" href={catalogHref(pathname, params, page - 1)} rel="prev">Anterior</a>
          ) : <span aria-disabled="true" className="min-h-11 rounded border border-outline-variant px-3 py-2 text-on-surface-variant">Anterior</span>}
          {pages.map((item, index) => item === "ellipsis" ? (
            <span key={`ellipsis-${index}`} aria-hidden="true" className="px-1">…</span>
          ) : item === page ? (
            <span key={item} aria-current="page" className="min-h-11 min-w-11 rounded bg-primary px-3 py-2 text-center text-on-primary">{item}</span>
          ) : (
            <a key={item} className="min-h-11 min-w-11 rounded border border-outline-variant px-3 py-2 text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" href={catalogHref(pathname, params, item)}>{item}</a>
          ))}
          {page < totalPages ? (
            <a className="min-h-11 rounded border border-outline-variant px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2" href={catalogHref(pathname, params, page + 1)} rel="next">Siguiente</a>
          ) : <span aria-disabled="true" className="min-h-11 rounded border border-outline-variant px-3 py-2 text-on-surface-variant">Siguiente</span>}
        </nav>
      )}
    </div>
  );
}
