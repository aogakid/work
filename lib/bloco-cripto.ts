/* Criptografia do bloco pela senha do login (desenho fechado em 2026-12-22).
 *
 * Mesma senha do login, transparente: PBKDF2-HMAC-SHA-256 (600 mil iterações,
 * recomendação OWASP) via Web Crypto nativo — sem WASM/dependência nova no
 * bundle do Plasmic, ~150 ms num desktop e algumas centenas de ms num celular,
 * uma vez por login. Salt aleatório por usuário deriva a chave que embrulha
 * (AES-256-GCM) uma chave de dados aleatória; o conteúdo é cifrado com essa
 * chave de dados, nonce novo a cada save. A chave de dados vive só em memória
 * (CryptoKey não extraível). Sem chave de recuperação, por decisão do Lucas:
 * esqueceu a senha, o conteúdo é irrecuperável.
 *
 * O AAD amarra cada ciphertext ao auth_id do dono: trocar linhas entre
 * usuários no banco não decifra. */

export const CRYPTO_VERSION = 1
export const KDF_ALGORITHM = "PBKDF2-HMAC-SHA-256"
export const KDF_ITERATIONS = 600_000

export interface CamposCripto {
    crypto_version: number
    kdf_algorithm: string
    kdf_iterations: number
    kdf_salt: string
    wrapped_key: string
    wrapped_key_nonce: string
    content_nonce: string
    content_ciphertext: string
}

export type LinhaCripto = Partial<CamposCripto>

const enc = new TextEncoder()
const dec = new TextDecoder()

function paraBase64(bytes: Uint8Array): string {
    let binario = ""
    const passo = 0x8000
    for (let i = 0; i < bytes.length; i += passo) {
        binario += String.fromCharCode(...bytes.subarray(i, i + passo))
    }
    return btoa(binario)
}

function deBase64(texto: string): Uint8Array {
    const binario = atob(texto)
    const bytes = new Uint8Array(binario.length)
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i)
    return bytes
}

const aadChave = (authId: string) => enc.encode(`bloco:v${CRYPTO_VERSION}:wrapped-key:${authId}`)
const aadConteudo = (authId: string) => enc.encode(`bloco:v${CRYPTO_VERSION}:content:${authId}`)

async function derivarChaveDaSenha(senha: string, salt: Uint8Array, iteracoes: number): Promise<CryptoKey> {
    const material = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveKey"])
    return crypto.subtle.deriveKey(
        { name: "PBKDF2", salt: salt as BufferSource, iterations: iteracoes, hash: "SHA-256" },
        material,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
    )
}

async function importarChaveDeDados(bruta: Uint8Array): Promise<CryptoKey> {
    return crypto.subtle.importKey("raw", bruta as BufferSource, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
}

export async function cifrarConteudo(
    chaveDeDados: CryptoKey,
    authId: string,
    textoPuro: string,
): Promise<{ content_nonce: string; content_ciphertext: string }> {
    const nonce = crypto.getRandomValues(new Uint8Array(12))
    const cifrado = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv: nonce as BufferSource, additionalData: aadConteudo(authId) as BufferSource },
        chaveDeDados,
        enc.encode(textoPuro),
    )
    return { content_nonce: paraBase64(nonce), content_ciphertext: paraBase64(new Uint8Array(cifrado)) }
}

/* Decifra só o conteúdo com a chave de dados já em memória (recarregar a
   versão salva num conflito entre abas, sem pedir a senha de novo). */
export async function decifrarConteudo(
    chaveDeDados: CryptoKey,
    authId: string,
    nonce: string,
    ciphertext: string,
): Promise<string> {
    return dec.decode(await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: deBase64(nonce) as BufferSource, additionalData: aadConteudo(authId) as BufferSource },
        chaveDeDados,
        deBase64(ciphertext) as BufferSource,
    ))
}

/* Material novo (cadastro ou migração): salt + chave de dados novos, conteúdo
   já cifrado. Quem chama só apaga o plaintext depois de reler a linha do
   banco e decifrar conferindo com o original. */
export async function criarMaterialCripto(
    senha: string,
    authId: string,
    textoPuro: string,
): Promise<{ campos: CamposCripto; chaveDeDados: CryptoKey }> {
    const salt = crypto.getRandomValues(new Uint8Array(16))
    const chaveDaSenha = await derivarChaveDaSenha(senha, salt, KDF_ITERATIONS)
    const chaveBruta = crypto.getRandomValues(new Uint8Array(32))
    const nonceEmbrulho = crypto.getRandomValues(new Uint8Array(12))
    const embrulhada = await crypto.subtle.encrypt(
        { name: "AES-GCM", iv: nonceEmbrulho as BufferSource, additionalData: aadChave(authId) as BufferSource },
        chaveDaSenha,
        chaveBruta as BufferSource,
    )
    const chaveDeDados = await importarChaveDeDados(chaveBruta)
    chaveBruta.fill(0)
    const conteudo = await cifrarConteudo(chaveDeDados, authId, textoPuro)
    return {
        campos: {
            crypto_version: CRYPTO_VERSION,
            kdf_algorithm: KDF_ALGORITHM,
            kdf_iterations: KDF_ITERATIONS,
            kdf_salt: paraBase64(salt),
            wrapped_key: paraBase64(new Uint8Array(embrulhada)),
            wrapped_key_nonce: paraBase64(nonceEmbrulho),
            ...conteudo,
        },
        chaveDeDados,
    }
}

export function temMaterialCripto(linha: LinhaCripto | null | undefined): linha is CamposCripto {
    return !!linha
        && linha.crypto_version === CRYPTO_VERSION
        && linha.kdf_algorithm === KDF_ALGORITHM
        && typeof linha.kdf_iterations === "number" && linha.kdf_iterations >= 100_000
        && !!linha.kdf_salt && !!linha.wrapped_key && !!linha.wrapped_key_nonce
        && !!linha.content_nonce && linha.content_ciphertext != null
}

/* Decifra a linha; lança se a senha não abre (senha trocada fora daqui,
   ciphertext adulterado/trocado de dono). Quem chama NÃO pode sobrescrever
   a linha nesse caso. */
export async function decifrarMaterial(
    senha: string,
    authId: string,
    linha: CamposCripto,
): Promise<{ textoPuro: string; chaveDeDados: CryptoKey }> {
    const chaveDaSenha = await derivarChaveDaSenha(senha, deBase64(linha.kdf_salt), linha.kdf_iterations)
    const chaveBruta = new Uint8Array(await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: deBase64(linha.wrapped_key_nonce) as BufferSource, additionalData: aadChave(authId) as BufferSource },
        chaveDaSenha,
        deBase64(linha.wrapped_key) as BufferSource,
    ))
    if (chaveBruta.length !== 32) throw new Error("chave de dados inválida")
    const chaveDeDados = await importarChaveDeDados(chaveBruta)
    chaveBruta.fill(0)
    const textoPuro = dec.decode(await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: deBase64(linha.content_nonce) as BufferSource, additionalData: aadConteudo(authId) as BufferSource },
        chaveDeDados,
        deBase64(linha.content_ciphertext) as BufferSource,
    ))
    return { textoPuro, chaveDeDados }
}

/* Username normalizado: caixa/espaço não criam contas nem páginas duplicadas.
   Linhas legadas com outra caixa são adotadas pelo auth_id na carga. */
export const normalizarUsername = (nome: string) => nome.trim().toLowerCase()

const SENHAS_OBVIAS = new Set([
    "123456", "1234567", "12345678", "123456789", "1234567890", "654321",
    "senha", "senha123", "password", "qwerty", "abc123", "111111", "000000",
    "123123", "a123456", "admin", "bloco", "aoga", "medicina", "residencia",
])

/* Só pra cadastro novo (quem já tem conta entra com a senha que tem): barra
   o óbvio sem impor regra de composição. */
export function senhaObvia(senha: string, username: string): boolean {
    const s = senha.toLowerCase()
    if (SENHAS_OBVIAS.has(s)) return true
    if (s === username || s === `${username}123`) return true
    if (/^(.)\1+$/.test(s)) return true
    if ("0123456789".includes(s) || "9876543210".includes(s)) return true
    if ("abcdefghijklmnopqrstuvwxyz".includes(s)) return true
    return false
}
