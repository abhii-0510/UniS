import fs from 'fs'
import os from 'os'
import path from 'path'
import { execFileSync, spawn } from 'child_process'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const frontendDir = path.resolve(__dirname, '..')
const certDir = path.join(frontendDir, '.cert')
const keyPath = path.join(certDir, 'dev.key')
const certPath = path.join(certDir, 'dev.crt')
const sanCachePath = path.join(certDir, 'san.txt')
const opensslConfPath = path.join(certDir, 'openssl.cnf')

const VIRTUAL_ADAPTER_RE = /vethernet|wsl|hyper-v|docker|vmware|virtualbox|vbox|loopback|tailscale|zerotier/i
const WIFI_ADAPTER_RE = /wi-fi|wifi|wlan|wireless/i

export function listLanIpv4Addresses() {
  const ifaces = os.networkInterfaces()
  const candidates = []

  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!addrs) continue
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue
      const isWifi = WIFI_ADAPTER_RE.test(name)
      const isVirtual = VIRTUAL_ADAPTER_RE.test(name)
      candidates.push({ name, address: addr.address, isWifi, isVirtual })
    }
  }

  candidates.sort((a, b) => {
    const scoreA = (a.isWifi ? 2 : 0) + (a.isVirtual ? -5 : 1)
    const scoreB = (b.isWifi ? 2 : 0) + (b.isVirtual ? -5 : 1)
    return scoreB - scoreA
  })

  return candidates
}

function findOpenSsl() {
  const candidates = [
    'openssl',
    'C:\\Program Files\\Git\\usr\\bin\\openssl.exe',
    'C:\\Program Files (x86)\\Git\\usr\\bin\\openssl.exe',
  ]
  for (const bin of candidates) {
    try {
      execFileSync(bin, ['version'], { stdio: 'ignore' })
      return bin
    } catch {
      // try next candidate
    }
  }
  return null
}

function buildSanList(ips) {
  const uniqueIps = Array.from(new Set(['127.0.0.1', ...ips]))
  return ['DNS:localhost', ...uniqueIps.map((ip) => `IP:${ip}`)].join(',')
}

function isCertStale(sanList) {
  if (!fs.existsSync(keyPath) || !fs.existsSync(certPath) || !fs.existsSync(sanCachePath)) {
    return true
  }
  const previousSan = fs.readFileSync(sanCachePath, 'utf8').trim()
  if (previousSan !== sanList) return true

  const ageMs = Date.now() - fs.statSync(certPath).mtimeMs
  const twentyFiveDaysMs = 25 * 24 * 60 * 60 * 1000
  return ageMs > twentyFiveDaysMs
}

export function ensureMobileCert() {
  const lanEntries = listLanIpv4Addresses()
  const sanList = buildSanList(lanEntries.map((e) => e.address))

  if (!isCertStale(sanList)) {
    return { lanEntries, certGenerated: false }
  }

  const openssl = findOpenSsl()
  if (!openssl) {
    console.error('[Mobile HTTPS] OpenSSL was not found. Install Git for Windows or OpenSSL to generate local mobile HTTPS certificates.')
    process.exit(1)
  }

  fs.mkdirSync(certDir, { recursive: true })
  const conf = [
    '[req]',
    'default_bits = 2048',
    'prompt = no',
    'default_md = sha256',
    'x509_extensions = v3_req',
    'distinguished_name = dn',
    '',
    '[dn]',
    'CN = UniS Local Mobile Dev',
    '',
    '[v3_req]',
    'basicConstraints = CA:FALSE',
    'keyUsage = digitalSignature, keyEncipherment',
    'extendedKeyUsage = serverAuth',
    `subjectAltName = ${sanList}`,
    '',
  ].join('\n')

  fs.writeFileSync(opensslConfPath, conf, 'utf8')

  execFileSync(
    openssl,
    [
      'req',
      '-x509',
      '-nodes',
      '-newkey',
      'rsa:2048',
      '-sha256',
      '-days',
      '30',
      '-keyout',
      keyPath,
      '-out',
      certPath,
      '-config',
      opensslConfPath,
      '-extensions',
      'v3_req',
    ],
    { stdio: 'pipe' }
  )

  fs.writeFileSync(sanCachePath, sanList, 'utf8')
  return { lanEntries, certGenerated: true }
}

const args = process.argv.slice(2)

if (args.includes('--print-lan-ip')) {
  const lanEntries = listLanIpv4Addresses()
  if (lanEntries[0]) {
    console.log(lanEntries[0].address)
  }
  process.exit(0)
}

const { lanEntries, certGenerated } = ensureMobileCert()

if (args.includes('--print-urls')) {
  const primary = lanEntries[0]
  if (primary) {
    console.log(`https://${primary.address}:5173`)
  }
  process.exit(0)
}

if (args.includes('--ensure-only')) {
  console.log(
    `[Mobile HTTPS] Certificate ${certGenerated ? 'generated' : 'ready'} for: ${
      lanEntries.map((e) => e.address).join(', ') || 'localhost'
    }`
  )
  process.exit(0)
}

if (args.includes('--dev')) {
  console.log('\n[Mobile HTTPS] Certificate ready. Open on your phone (same Wi-Fi / Hotspot):')
  if (lanEntries.length === 0) {
    console.log('  -> Connect Wi-Fi or hotspot first, then open https://localhost:5173')
  } else {
    for (const entry of lanEntries) {
      console.log(`  -> https://${entry.address}:5173   (${entry.name})`)
    }
  }
  console.log('  Note: On first load, tap Advanced -> Proceed to trust the local dev cert.\n')

  const viteBin = path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js')
  const child = spawn(process.execPath, [viteBin], {
    cwd: frontendDir,
    stdio: 'inherit',
    env: { ...process.env, VITE_HTTPS: 'true' },
  })
  child.on('exit', (code) => process.exit(code ?? 0))
}
