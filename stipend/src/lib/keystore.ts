/**
 * keystore.ts
 *
 * Local AES-256-GCM encrypted keystore for agent wallet private keys.
 * Single file at KEYSTORE_PATH. Encryption key derived from STIPEND_SECRET
 * via scrypt — set this to a strong random string in your environment.
 *
 * The keystore stores:
 *   - The owner private key (the EOA controlling the smart contract wallet
 *     in `contract` mode, or the wallet itself in `eoa` mode).
 *   - In `contract` mode: the deployed AgentWallet contract address per chain.
 */

import { randomBytes, scryptSync, createCipheriv, createDecipheriv } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { KEYSTORE_PATH, ENCRYPTION_SECRET, type ChainId } from '../config.js'

export interface WalletRecord {
  id: string
  label: string
  ownerAddress: `0x${string}`         // EOA controlling the wallet
  encryptedPrivateKey: string         // base64
  iv: string                          // base64
  authTag: string                     // base64
  createdAt: number
  contractAddresses: Partial<Record<ChainId, `0x${string}`>>  // per-chain SC wallet addresses
  mode: 'contract' | 'eoa'
}

interface KeystoreFile {
  version: 1
  wallets: Record<string, WalletRecord>
}

const SCRYPT_SALT = Buffer.from('stipend-v1-keystore-salt', 'utf-8')

function deriveKey(): Buffer {
  if (!ENCRYPTION_SECRET || ENCRYPTION_SECRET.length < 16) {
    throw new Error(
      'STIPEND_SECRET environment variable must be set to a strong random string (>=16 chars). ' +
      'Generate one with: openssl rand -base64 32'
    )
  }
  return scryptSync(ENCRYPTION_SECRET, SCRYPT_SALT, 32)
}

function encrypt(plaintext: string): { ciphertext: string; iv: string; authTag: string } {
  const key = deriveKey()
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ct = Buffer.concat([cipher.update(plaintext, 'utf-8'), cipher.final()])
  return {
    ciphertext: ct.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  }
}

function decrypt(ciphertext: string, iv: string, authTag: string): string {
  const key = deriveKey()
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'))
  decipher.setAuthTag(Buffer.from(authTag, 'base64'))
  const pt = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final(),
  ])
  return pt.toString('utf-8')
}

function load(): KeystoreFile {
  if (!existsSync(KEYSTORE_PATH)) {
    return { version: 1, wallets: {} }
  }
  const raw = readFileSync(KEYSTORE_PATH, 'utf-8')
  return JSON.parse(raw)
}

function save(store: KeystoreFile): void {
  mkdirSync(dirname(KEYSTORE_PATH), { recursive: true, mode: 0o700 })
  writeFileSync(KEYSTORE_PATH, JSON.stringify(store, null, 2), { mode: 0o600 })
}

export function createWallet(label: string, mode: 'contract' | 'eoa'): WalletRecord {
  const pk = generatePrivateKey()
  const account = privateKeyToAccount(pk)
  const enc = encrypt(pk)
  const id = `wallet_${Date.now()}_${randomBytes(4).toString('hex')}`

  const record: WalletRecord = {
    id,
    label,
    ownerAddress: account.address,
    encryptedPrivateKey: enc.ciphertext,
    iv: enc.iv,
    authTag: enc.authTag,
    createdAt: Date.now(),
    contractAddresses: {},
    mode,
  }

  const store = load()
  store.wallets[id] = record
  save(store)
  return record
}

export function getWallet(id: string): WalletRecord | null {
  return load().wallets[id] ?? null
}

export function listWallets(): WalletRecord[] {
  return Object.values(load().wallets).sort((a, b) => b.createdAt - a.createdAt)
}

export function getPrivateKey(id: string): `0x${string}` {
  const record = getWallet(id)
  if (!record) throw new Error(`Wallet not found: ${id}`)
  return decrypt(record.encryptedPrivateKey, record.iv, record.authTag) as `0x${string}`
}

export function setContractAddress(id: string, chainId: ChainId, address: `0x${string}`): void {
  const store = load()
  const record = store.wallets[id]
  if (!record) throw new Error(`Wallet not found: ${id}`)
  record.contractAddresses[chainId] = address
  save(store)
}
