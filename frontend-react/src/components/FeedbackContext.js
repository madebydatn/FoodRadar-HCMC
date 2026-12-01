import { createContext, useContext } from 'react'

export const FeedbackContext = createContext(null)

export function useFeedback() {
  const value = useContext(FeedbackContext)
  if (!value) {
    throw new Error('useFeedback phải được sử dụng bên trong FeedbackProvider.')
  }
  return value
}
