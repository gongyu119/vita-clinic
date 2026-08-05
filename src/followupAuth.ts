/** 诊疗档案登录态（token + 用户信息），供顶栏 / 档案页 / 通知共用 */

export const FOLLOWUP_TOKEN_KEY = 'vita_followup_token'
export const FOLLOWUP_USER_KEY = 'vita_followup_user'
export const AUTH_CHANGED_EVENT = 'vita-auth-changed'

export type FollowupAuthUser = {
  token: string
  userId: string
  displayName: string
  username: string
}

export function getFollowupToken(): string | null {
  try {
    return localStorage.getItem(FOLLOWUP_TOKEN_KEY)
  } catch {
    return null
  }
}

export function loadFollowupUser(): FollowupAuthUser | null {
  try {
    const raw = localStorage.getItem(FOLLOWUP_USER_KEY)
    const token = localStorage.getItem(FOLLOWUP_TOKEN_KEY)
    if (!raw || !token) return null
    const parsed = JSON.parse(raw) as Omit<FollowupAuthUser, 'token'>
    return { ...parsed, token }
  } catch {
    return null
  }
}

export function notifyAuthChanged() {
  window.dispatchEvent(new Event(AUTH_CHANGED_EVENT))
  window.dispatchEvent(new Event('vita-notifications-refresh'))
}

export function saveFollowupUser(user: FollowupAuthUser) {
  localStorage.setItem(FOLLOWUP_TOKEN_KEY, user.token)
  localStorage.setItem(
    FOLLOWUP_USER_KEY,
    JSON.stringify({
      userId: user.userId,
      displayName: user.displayName,
      username: user.username,
    }),
  )
  notifyAuthChanged()
}

export function clearFollowupUser() {
  localStorage.removeItem(FOLLOWUP_TOKEN_KEY)
  localStorage.removeItem(FOLLOWUP_USER_KEY)
  notifyAuthChanged()
}
