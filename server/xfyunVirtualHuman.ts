type XfyunConfig = {
  appId: string
  apiKey: string
  apiSecret: string
  serviceId: string
  avatarId: string
}

export function getXfyunConfig(): XfyunConfig | null {
  const config = {
    appId: process.env.XFYUN_APP_ID ?? '',
    apiKey: process.env.XFYUN_API_KEY ?? '',
    apiSecret: process.env.XFYUN_API_SECRET ?? '',
    serviceId: process.env.XFYUN_SERVICE_ID ?? '',
    avatarId: process.env.XFYUN_AVATAR_ID ?? '',
  }

  return Object.values(config).every(Boolean) ? config : null
}

// SDK request signing and session creation belong on the server. Add the exact
// endpoint and signing fields from the iFlytek developer documentation here.
export async function createVirtualHumanSession() {
  const config = getXfyunConfig()
  if (!config) {
    throw new Error(
      '讯飞虚拟人未配置：请在 .env 填写 XFYUN_APP_ID、API_KEY、API_SECRET、SERVICE_ID 和 AVATAR_ID。',
    )
  }

  return { provider: 'xfyun', avatarId: config.avatarId, serviceId: config.serviceId }
}
