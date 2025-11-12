"use client"

import { useEffect, useRef } from "react"
import Image from "next/image"
import { cn } from "@/lib/utils"

interface Star {
  x: number
  y: number
  size: number
  opacity: number
  twinkleSpeed: number
}

interface Comet {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  opacity: number
  tailLength: number
}

export const AnimatedSpaceBackground = ({
  className,
}: {
  className?: string
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const animationRef = useRef<number>()
  const starsRef = useRef<Star[]>([])
  const cometsRef = useRef<Comet[]>([])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext("2d")
    if (!ctx) return

    const resizeCanvas = () => {
      canvas.width = canvas.offsetWidth
      canvas.height = canvas.offsetHeight
      initializeStars()
      initializeComets()
    }

    const initializeStars = () => {
      const starCount = Math.floor((canvas.width * canvas.height) / 8000)
      starsRef.current = Array.from({ length: starCount }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        size: Math.random() * 2 + 0.5,
        opacity: Math.random() * 0.8 + 0.2,
        twinkleSpeed: Math.random() * 0.001 + 0.0005,
      }))
    }

    const initializeComets = () => {
      cometsRef.current = Array.from({ length: 3 }, () => ({
        x: -50, // Start from left edge
        y: Math.random() * canvas.height * 0.3, // Start from upper portion (left corner area)
        vx: Math.random() * 1.5 + 0.8, // Always move right (positive vx)
        vy: Math.random() * 0.8 + 0.2, // Slight downward movement
        size: Math.random() * 3 + 2,
        opacity: Math.random() * 0.6 + 0.4,
        tailLength: Math.random() * 20 + 10,
      }))
    }

    const animate = (time: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      // Draw twinkling stars
      starsRef.current.forEach((star) => {
        star.opacity = 0.2 + Math.abs(Math.sin(time * star.twinkleSpeed)) * 0.8

        ctx.beginPath()
        ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255, 255, 255, ${star.opacity})`
        ctx.fill()

        // Add sparkle effect for larger stars
        if (star.size > 1.5) {
          ctx.beginPath()
          ctx.moveTo(star.x - star.size * 2, star.y)
          ctx.lineTo(star.x + star.size * 2, star.y)
          ctx.moveTo(star.x, star.y - star.size * 2)
          ctx.lineTo(star.x, star.y + star.size * 2)
          ctx.strokeStyle = `rgba(255, 255, 255, ${star.opacity * 0.5})`
          ctx.lineWidth = 0.5
          ctx.stroke()
        }
      })

      // Draw comets with tails
      cometsRef.current.forEach((comet) => {
        // Update comet position
        comet.x += comet.vx
        comet.y += comet.vy

        if (comet.x > canvas.width + 50) {
          comet.x = -50
          comet.y = Math.random() * canvas.height * 0.3 // Reset to upper left area
          comet.vx = Math.random() * 1.5 + 0.8 // New random speed but always rightward
          comet.vy = Math.random() * 0.8 + 0.2 // New random downward speed
        }

        // Draw comet tail
        const gradient = ctx.createLinearGradient(
          comet.x - comet.vx * comet.tailLength,
          comet.y - comet.vy * comet.tailLength,
          comet.x,
          comet.y,
        )
        gradient.addColorStop(0, `rgba(135, 206, 235, 0)`)
        gradient.addColorStop(0.5, `rgba(135, 206, 235, ${comet.opacity * 0.3})`)
        gradient.addColorStop(1, `rgba(255, 255, 255, ${comet.opacity})`)

        ctx.beginPath()
        ctx.moveTo(comet.x - comet.vx * comet.tailLength, comet.y - comet.vy * comet.tailLength)
        ctx.lineTo(comet.x, comet.y)
        ctx.strokeStyle = gradient
        ctx.lineWidth = comet.size
        ctx.lineCap = "round"
        ctx.stroke()

        // Draw comet head
        ctx.beginPath()
        ctx.arc(comet.x, comet.y, comet.size, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(255, 255, 255, ${comet.opacity})`
        ctx.fill()

        // Add glow effect
        ctx.beginPath()
        ctx.arc(comet.x, comet.y, comet.size * 2, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(135, 206, 235, ${comet.opacity * 0.2})`
        ctx.fill()
      })

      animationRef.current = requestAnimationFrame(animate)
    }

    resizeCanvas()
    window.addEventListener("resize", resizeCanvas)
    animationRef.current = requestAnimationFrame(animate)

    return () => {
      window.removeEventListener("resize", resizeCanvas)
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current)
      }
    }
  }, [])

  return (
    <div className={cn("absolute inset-0", className)}>
      {/* Static space background image */}
      <Image
        src="/space-background.png"
        alt="Space background"
        fill
        className="object-cover rounded-[42px] md:rounded-[72px]"
        priority
      />

      {/* Animated overlay canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full rounded-[42px] md:rounded-[72px]"
        style={{ pointerEvents: "none" }}
      />
    </div>
  )
}
