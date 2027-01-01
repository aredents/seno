declare module 'virtual:about' {
  export const version: string
  export const repo: string // "pemilik/repo", kosong kalau dibangun di luar GitHub Actions
  export const libs: { name: string; version: string; license: string; text: string }[]
}
