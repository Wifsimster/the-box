import { io, Socket } from 'socket.io-client'
import type {
    GeoRewardedEvent,
    GeoTierUpEvent,
} from '@the-box/types'
import { useGeoStore } from '@/stores/geoStore'

const SOCKET_URL = import.meta.env.VITE_API_URL || undefined

let socket: Socket | null = null
let currentUserId: string | null = null

function createSocket(): Socket {
    const path = SOCKET_URL ? `${SOCKET_URL}/geo` : '/geo'
    return io(path, {
        autoConnect: false,
        path: '/socket.io',
        withCredentials: true,
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        reconnectionAttempts: Infinity,
        randomizationFactor: 0.5,
    })
}

function getGeoSocket(): Socket {
    if (socket) return socket
    socket = createSocket()
    socket.on('connect', () => {
        if (currentUserId) socket?.emit('join_user', currentUserId)
    })
    socket.on('geo:contribution:rewarded', (e: GeoRewardedEvent) => {
        useGeoStore.getState().ingestRewardedEvent(e)
    })
    socket.on('geo:contributor:tier_up', (e: GeoTierUpEvent) => {
        useGeoStore.getState().ingestTierUpEvent(e)
    })
    return socket
}

export function connectGeoSocket(userId: string | null | undefined): void {
    const nextUserId = userId ?? null
    const s = getGeoSocket()
    if (nextUserId !== currentUserId) {
        currentUserId = nextUserId
        s.disconnect()
    }
    if (currentUserId && !s.connected) s.connect()
}
