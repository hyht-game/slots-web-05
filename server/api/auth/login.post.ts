import { createAuthSession, createMockAuthUser, getBodyString } from '../../utils/auth-session'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const email = getBodyString(body?.email)
  const password = getBodyString(body?.password)

  if (!email) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please enter your email.',
    })
  }

  if (!password) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please enter your password.',
    })
  }

  return createAuthSession('password', createMockAuthUser(email))
})
