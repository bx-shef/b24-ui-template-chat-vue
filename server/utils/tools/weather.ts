import type { UIToolInvocation } from 'ai'
import { tool } from 'ai'
import { z } from 'zod'

export type WeatherUIToolInvocation = UIToolInvocation<typeof weatherTool>

const getWeatherData = (k: string) => ({
  'sunny': { text: 'Ясно', icon: 'i-bx24-outline-sun' },
  'partly-cloudy': { text: 'Переменная облачность', icon: 'i-lucide-cloud-sun' },
  'cloudy': { text: 'Облачно', icon: 'i-bx24-outline-cloud' },
  'rainy': { text: 'Дождь', icon: 'i-lucide-cloud-rain' },
  'foggy': { text: 'Туман', icon: 'i-lucide-cloud-fog' }
}[k] || { text: 'Ясно', icon: 'i-bx24-outline-sun' })

export const weatherTool = tool({
  description: 'Generate an explicitly illustrative weather card with sample data; always identify it as a demo, never as a real forecast',
  inputSchema: z.object({ location: z.string().describe('Location for weather') }),
  execute: async ({ location }) => {
    // Create a delay to simulate the input-available state
    await new Promise(resolve => setTimeout(resolve, 1500))

    const temp = Math.floor(Math.random() * 35) + 5
    const conds = ['sunny', 'partly-cloudy', 'cloudy', 'rainy', 'foggy'] as const
    return {
      location,
      temperature: Math.round(temp),
      temperatureHigh: Math.round(temp + Math.random() * 5 + 2),
      temperatureLow: Math.round(temp - Math.random() * 5 - 2),
      condition: getWeatherData(conds[Math.floor(Math.random() * conds.length)]!),
      humidity: Math.floor(Math.random() * 60) + 20,
      windSpeed: Math.floor(Math.random() * 25) + 5,
      dailyForecast: Array.from({ length: 5 }, (_, index) => new Date(Date.now() + index * 86400000).toLocaleDateString('ru-RU', { weekday: 'short' })).map((day, i) => ({
        day,
        high: Math.round(temp + Math.random() * 8 - 2),
        low: Math.round(temp - Math.random() * 8 - 3),
        condition: getWeatherData(conds[(Math.floor(Math.random() * conds.length) + i) % conds.length]!)
      }))
    }
  }
})
