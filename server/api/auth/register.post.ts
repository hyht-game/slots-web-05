import { createAuthSession, createMockAuthUser, getBodyString } from '../../utils/auth-session'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const displayName = getBodyString(body?.displayName)
  const email = getBodyString(body?.email)
  const password = getBodyString(body?.password)

  if (!displayName) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Please enter your username.',
    })
  }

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

  return createAuthSession('register', createMockAuthUser(email, displayName))
})
