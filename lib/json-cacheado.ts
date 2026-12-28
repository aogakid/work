/*
 * JSON clínico de /contents buscado uma vez por sessão.
 *
 * Sem isto, cada montagem da ferramenta (abrir companion, voltar pra
 * página) refazia o fetch — e vários usavam cache: "no-store", que
 * também impedia o cache HTTP do navegador. Aqui a promessa fica em
 * memória: remontar é instantâneo, e o fetch em si usa o cache HTTP
 * normal (revalidação por etag). Falha não fica cacheada: a próxima
 * tentativa busca de novo.
 */
const cache = new Map<string, Promise<unknown>>()

export function buscarJsonCacheado<T>(url: string): Promise<T> {
    const existente = cache.get(url)
    if (existente) return existente as Promise<T>
    const promessa = fetch(url).then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status)
        return r.json() as Promise<unknown>
    })
    cache.set(url, promessa)
    promessa.catch(function () {
        if (cache.get(url) === promessa) cache.delete(url)
    })
    return promessa as Promise<T>
}
