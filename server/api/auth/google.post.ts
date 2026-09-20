import { createAuthSession, createMockAuthUser, getBodyString } from '../../utils/auth-session'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const accessToken = getBodyString(body?.accessToken)

  if (!accessToken) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Google login did not return a valid token.',
    })
  }

  // 当前为站内接口占位：真实后端应校验 Google access token 后再创建/查找用户。
  const user = createMockAuthUser('google-user@spinbison.com', 'Google Player')
  return createAuthSession('google', user)
})
