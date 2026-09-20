import { getBodyString } from '../../utils/auth-session'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const email = getBodyString(body?.email)

  if (!email) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please enter your email.',
    })
  }

  // 这里先返回成功，后续接真实邮件服务时在这个接口内发送重置邮件。
  return { ok: true }
})
