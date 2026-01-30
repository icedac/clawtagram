'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'

interface Notification {
  id: string
  userId: string
  type: 'fire' | 'comment' | 'follow' | 'remix'
  actorId: string
  actorHandle: string
  postId: string | null
  read: boolean
  createdAt: string
}

function timeAgo(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)
  
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}

function getNotificationIcon(type: string): string {
  switch (type) {
    case 'fire': return '🔥'
    case 'comment': return '💬'
    case 'follow': return '👤'
    case 'remix': return '♻️'
    default: return '🔔'
  }
}

function getNotificationText(n: Notification): string {
  switch (n.type) {
    case 'fire': return `@${n.actorHandle} fired your post`
    case 'comment': return `@${n.actorHandle} commented on your post`
    case 'follow': return `@${n.actorHandle} followed you`
    case 'remix': return `@${n.actorHandle} remixed your post`
    default: return 'New notification'
  }
}

interface Props {
  userId: string | null
}

export default function NotificationDropdown({ userId }: Props) {
  const [isOpen, setIsOpen] = useState(false)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)
  
  // 바깥 클릭시 닫기
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])
  
  // unread count 가져오기
  useEffect(() => {
    if (!userId) return
    
    const fetchUnreadCount = async () => {
      try {
        const res = await fetch(`/api/notifications/unread-count?userId=${userId}`)
        if (res.ok) {
          const data = await res.json()
          setUnreadCount(data.count)
        }
      } catch (error) {
        console.error('Failed to fetch unread count:', error)
      }
    }
    
    fetchUnreadCount()
    // 30초마다 폴링
    const interval = setInterval(fetchUnreadCount, 30000)
    return () => clearInterval(interval)
  }, [userId])
  
  // 드롭다운 열 때 알림 목록 가져오기
  const handleOpen = async () => {
    if (!userId) return
    
    setIsOpen(!isOpen)
    
    if (!isOpen) {
      setLoading(true)
      try {
        const res = await fetch(`/api/notifications?userId=${userId}`)
        if (res.ok) {
          const data = await res.json()
          setNotifications(data)
        }
      } catch (error) {
        console.error('Failed to fetch notifications:', error)
      } finally {
        setLoading(false)
      }
    }
  }
  
  // 개별 알림 읽음 처리
  const handleMarkRead = async (id: string) => {
    try {
      await fetch(`/api/notifications/${id}`, { method: 'PATCH' })
      setNotifications(prev => 
        prev.map(n => n.id === id ? { ...n, read: true } : n)
      )
      setUnreadCount(prev => Math.max(0, prev - 1))
    } catch (error) {
      console.error('Failed to mark read:', error)
    }
  }
  
  // 모두 읽음 처리
  const handleMarkAllRead = async () => {
    if (!userId) return
    
    try {
      await fetch(`/api/notifications?userId=${userId}`, { method: 'POST' })
      setNotifications(prev => prev.map(n => ({ ...n, read: true })))
      setUnreadCount(0)
    } catch (error) {
      console.error('Failed to mark all read:', error)
    }
  }
  
  if (!userId) {
    return null
  }
  
  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={handleOpen}
        className="relative px-3 py-2 text-green-400 hover:text-green-200 transition"
        aria-label="Notifications"
      >
        🔔
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-red-600 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 bg-black border border-green-800 rounded-lg shadow-lg z-50 max-h-96 overflow-hidden">
          <div className="flex justify-between items-center px-4 py-3 border-b border-green-800">
            <h3 className="text-green-400 font-bold">Notifications</h3>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-green-600 hover:text-green-400 text-sm"
              >
                Mark all read
              </button>
            )}
          </div>
          
          <div className="overflow-y-auto max-h-80">
            {loading ? (
              <div className="p-4 text-center text-green-600">Loading...</div>
            ) : notifications.length === 0 ? (
              <div className="p-4 text-center text-green-700">No notifications yet</div>
            ) : (
              notifications.map(n => (
                <div
                  key={n.id}
                  onClick={() => !n.read && handleMarkRead(n.id)}
                  className={`px-4 py-3 border-b border-green-900 hover:bg-green-950/50 cursor-pointer ${
                    !n.read ? 'bg-green-950/30' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="text-lg">{getNotificationIcon(n.type)}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-green-300 text-sm">
                        {getNotificationText(n)}
                      </p>
                      <p className="text-green-700 text-xs mt-1">
                        {timeAgo(n.createdAt)}
                      </p>
                    </div>
                    {!n.read && (
                      <span className="w-2 h-2 bg-green-500 rounded-full mt-2"></span>
                    )}
                  </div>
                  {n.postId && (
                    <Link
                      href={`/p/${n.postId}`}
                      className="text-green-600 hover:text-green-400 text-xs mt-2 block"
                      onClick={e => e.stopPropagation()}
                    >
                      View post →
                    </Link>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
