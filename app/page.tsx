'use client'

import { useEffect, useState, useRef } from 'react'
import { supabase } from '@/lib/supabase' 
import { useRouter } from 'next/navigation'
import { 
  ShieldCheck, ShieldAlert, Car, RefreshCw, Trash2, Plus, LogOut, 
  CheckCircle, AlertCircle, AlertTriangle, Users, CheckSquare, Save, Edit, 
  Wifi, RefreshCcw, Heart, User 
} from 'lucide-react'

// --- Tipe Data ---
type AccessLog = {
  id: number
  plate_text: string
  status: 'GRANTED' | 'DENIED'
  created_at: string
}

type AuthorizedPlate = {
  id: number
  plate_text: string
  owner_name: string
  user_id: string
  profiles?: { email: string; username: string } 
}

type UserProfile = {
  id: string
  email: string
  username: string
  created_at: string
  is_approved: boolean
  max_vehicles: number
}

// --- DATA ANGGOTA KELOMPOK & JABATAN (EDIT DI SINI) ---
const teamMembers = [
  { name: "Alfa Rins Efrata", role: "CEO & CMO", nim: "2303421022", image: "/team/alfa.jpeg" },
  { name: "Astia Nia Ananda", role: "CFO", nim: "2303421023", image: "/team/astia.jpeg" },
  { name: "Maulana Dzulqairil Cahya", role: "CTO & COO", nim: "2303421005", image: "/team/maulana.jpeg" },
  { name: "Nazwa Ayla Azzura", role: "Customer Support", nim: "2303421028",image: "/team/nazwa.jpeg" }, 
  { name: "Rafael Averoez Khan", role: "Field Technician", nim: "2303421012", image: "/team/rafael.jpeg" }, 
]

export default function Dashboard() {
  const router = useRouter()
  
  // State Data & UI
  const [logs, setLogs] = useState<AccessLog[]>([])
  const [plates, setPlates] = useState<AuthorizedPlate[]>([])
  const [allUsers, setAllUsers] = useState<UserProfile[]>([])
  const [newPlate, setNewPlate] = useState('')
  const [newOwner, setNewOwner] = useState('')
  const [loading, setLoading] = useState(false)
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [role, setRole] = useState<'user' | 'admin'>('user')
  const [myLimit, setMyLimit] = useState(3)
  
  // Modals & Popups
  const [popup, setPopup] = useState({ show: false, message: '', type: 'success' })
  const [deleteModal, setDeleteModal] = useState({ show: false, id: 0, plateText: '' })
  const [showCredits, setShowCredits] = useState(false) 
  
  // Edit Limit
  const [editingLimitId, setEditingLimitId] = useState<string | null>(null)
  const [tempLimitVal, setTempLimitVal] = useState<number>(3)

  // Status Koneksi
  const [isConnected, setIsConnected] = useState(false)
  const [lastUpdate, setLastUpdate] = useState<string>('-')
  
  // Refs
  const userRef = useRef<any>(null)
  const roleRef = useRef<string>('user')

  const showPopup = (msg: string, type: 'success' | 'error' = 'success') => setPopup({ show: true, message: msg, type })
  const closePopup = () => setPopup({ ...popup, show: false })
  const closeDeleteModal = () => setDeleteModal({ show: false, id: 0, plateText: '' })

  // --- 1. SETUP ---
  useEffect(() => {
    let channel: any;
    let pollingInterval: NodeJS.Timeout;

    const initDashboard = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push('/login'); return }

      setCurrentUser(user)
      userRef.current = user

      const { data: profile } = await supabase.from('profiles').select('*').eq('id', user.id).single()
      const userRole = profile?.role || 'user'
      setRole(userRole)
      roleRef.current = userRole
      setMyLimit(profile?.max_vehicles || 3)

      await fetchData(user, userRole)

      channel = supabase
        .channel('dashboard-room')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'access_logs' }, () => {
            fetchData(userRef.current, roleRef.current)
            setIsConnected(true)
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'authorized_plates' }, () => fetchData(userRef.current, roleRef.current))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () => fetchData(userRef.current, roleRef.current))
        .subscribe((status) => {
            if (status === 'SUBSCRIBED') setIsConnected(true)
            else setIsConnected(false)
        })
    }

    initDashboard()

    pollingInterval = setInterval(() => {
        if (userRef.current) fetchData(userRef.current, roleRef.current)
    }, 3000)

    return () => {
      if (channel) supabase.removeChannel(channel)
      if (pollingInterval) clearInterval(pollingInterval)
    }
  }, [])

  // --- 2. Fetch Data ---
  const fetchData = async (user: any, userRole: string) => {
    setLastUpdate(new Date().toLocaleTimeString())
    const { data: logsData } = await supabase.from('access_logs').select('*').order('created_at', { ascending: false }).limit(50)
    
    setLogs((prev) => {
        if (JSON.stringify(prev) !== JSON.stringify(logsData)) return logsData || []
        return prev
    })

    let finalPlates: AuthorizedPlate[] = []
    if (userRole === 'admin') {
      const { data: allPlates } = await supabase.from('authorized_plates').select('*').order('created_at', { ascending: false })
      const { data: allProfiles } = await supabase.from('profiles').select('*').order('created_at', { ascending: false })

      if (allPlates && allProfiles) {
         finalPlates = allPlates.map((plate) => {
            const ownerProfile = allProfiles.find((p) => p.id === plate.user_id)
            return {
              ...plate,
              profiles: ownerProfile ? { email: ownerProfile.email, username: ownerProfile.username } : undefined
            }
         })
      }
      if (allProfiles) setAllUsers(allProfiles as any)
    } else {
      const { data } = await supabase.from('authorized_plates').select('*').eq('user_id', user.id).order('created_at', { ascending: false })
      if (data) finalPlates = data
      const { data: myProfile } = await supabase.from('profiles').select('max_vehicles').eq('id', user.id).single()
      if (myProfile) setMyLimit(myProfile.max_vehicles)
    }
    setPlates(finalPlates)
  }

  // --- 3. Actions ---
  const handleAddPlate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPlate) return
    if (role === 'user' && plates.length >= myLimit) { showPopup(`Kuota Penuh! Batas: ${myLimit}.`, 'error'); return }
    setLoading(true)
    const cleanPlate = newPlate.toUpperCase().replace(/\s/g, '')
    const { error } = await supabase.from('authorized_plates').insert([{ plate_text: cleanPlate, owner_name: newOwner, user_id: currentUser.id }])
    if (!error) { setNewPlate(''); setNewOwner(''); fetchData(currentUser, role); showPopup('Berhasil tambah kendaraan!', 'success') } 
    else { showPopup('Gagal: ' + error.message, 'error') }
    setLoading(false)
  }

  const initiateDelete = (id: number, text: string) => setDeleteModal({ show: true, id, plateText: text })
  const confirmDelete = async () => {
    closeDeleteModal() 
    const { error } = await supabase.from('authorized_plates').delete().eq('id', deleteModal.id)
    if (!error) { showPopup('Dihapus.', 'success'); fetchData(currentUser, role) } 
    else { showPopup('Gagal: ' + error.message, 'error') }
  }

  const approveUser = async (userId: string, username: string) => {
    const { error } = await supabase.from('profiles').update({ is_approved: true }).eq('id', userId)
    if (!error) showPopup(`User ${username} disetujui!`, 'success')
    else showPopup('Gagal: ' + error.message, 'error')
  }

  const saveLimit = async (userId: string) => {
    const { error } = await supabase.from('profiles').update({ max_vehicles: tempLimitVal }).eq('id', userId)
    if (!error) { showPopup('Limit diupdate!', 'success'); setEditingLimitId(null) } 
    else showPopup('Gagal: ' + error.message, 'error')
  }

  const handleLogout = async () => { await supabase.auth.signOut(); router.push('/login') }

  if (!currentUser) return <div className="min-h-screen flex items-center justify-center text-brand-purple font-bold animate-pulse">Memuat akses...</div>

  return (
    // BACKGROUND: Radial Gradient Halus
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-gray-50 via-brand-purple/5 to-gray-100 p-4 md:p-8 font-sans relative animate-in fade-in duration-500 pb-28">
      
      {/* STATUS BAR */}
      <div className={`fixed top-0 left-0 right-0 text-[10px] md:text-xs py-2 px-4 text-center z-[100] flex flex-wrap justify-center items-center gap-2 md:gap-4 shadow-sm font-bold transition-all duration-500 ${isConnected ? 'bg-gradient-to-r from-brand-pink/10 to-brand-purple/10 text-brand-purple border-b border-brand-purple/10' : 'bg-gray-100 text-gray-500'}`}>
         <span className="flex items-center gap-1">
            {isConnected ? <Wifi className="w-3 h-3 text-brand-pink"/> : <RefreshCcw className="w-3 h-3 animate-spin"/>}
            {isConnected ? "LIVE CONNECTION" : "SYNCING..."}
         </span>
         <span className="opacity-30">|</span>
         <span>Updated: {lastUpdate}</span>
      </div>

      {/* POPUP NOTIFIKASI */}
      {popup.show && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-brand-purple/20 backdrop-blur-sm px-4">
          <div className="bg-white p-6 rounded-2xl shadow-2xl w-full max-w-sm flex flex-col items-center text-center animate-in zoom-in-95 border-t-4 border-brand-purple">
            <div className={`mb-4 p-3 rounded-full ${popup.type === 'success' ? 'bg-gradient-to-br from-brand-pink/20 to-brand-purple/20 text-brand-pink' : 'bg-brand-coral/10 text-brand-coral'}`}>
              {popup.type === 'success' ? <CheckCircle className="w-8 h-8" /> : <AlertCircle className="w-8 h-8" />}
            </div>
            <h3 className={`text-lg font-bold mb-2 ${popup.type === 'success' ? 'text-brand-purple' : 'text-brand-coral'}`}>
                {popup.type === 'success' ? 'Berhasil!' : 'Gagal'}
            </h3>
            <p className="text-gray-600 text-sm mb-6">{popup.message}</p>
            <button onClick={closePopup} className="w-full py-3 rounded-xl font-bold text-white bg-gradient-to-r from-brand-purple to-brand-pink hover:from-brand-purple/90 hover:to-brand-pink/90 shadow-md transition-all active:scale-95">OK</button>
          </div>
        </div>
      )}

      {/* DELETE MODAL */}
      {deleteModal.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-purple/20 backdrop-blur-sm px-4">
          <div className="bg-white p-6 rounded-2xl shadow-2xl w-full max-w-sm flex flex-col items-center text-center border-t-4 border-brand-coral animate-in zoom-in-95">
            <div className="mb-4 p-3 rounded-full bg-brand-coral/10 text-brand-coral"><AlertTriangle className="w-8 h-8" /></div>
            <h3 className="text-lg font-bold mb-2 text-gray-900">Hapus Kendaraan?</h3>
            <p className="text-gray-600 text-sm mb-6">Yakin hapus <span className="font-bold text-black">"{deleteModal.plateText}"</span>?</p>
            <div className="flex gap-3 w-full">
                <button onClick={closeDeleteModal} className="flex-1 py-3 rounded-xl font-bold text-gray-700 bg-gray-100 hover:bg-gray-200">Batal</button>
                <button onClick={confirmDelete} className="flex-1 py-3 rounded-xl font-bold text-white bg-gradient-to-r from-brand-coral to-red-600 hover:from-brand-coral/90 hover:to-red-600/90 shadow-md transition-all active:scale-95">Hapus</button>
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL CREDITS (DENGAN JABATAN) --- */}
      {showCredits && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-brand-purple/30 backdrop-blur-md px-4 animate-in fade-in duration-300" onClick={() => setShowCredits(false)}>
          <div className="bg-white p-6 md:p-8 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto transform scale-100 animate-in zoom-in-95 duration-300 relative no-scrollbar border-t-4 border-brand-pink" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setShowCredits(false)} className="absolute top-3 right-3 md:top-4 md:right-4 text-gray-400 hover:text-brand-coral bg-gray-50 p-2 rounded-full transition-all hover:bg-brand-coral/10"><Trash2 className="w-5 h-5 md:w-6 md:h-6 rotate-45" /></button>
            
            <div className="text-center mb-6 md:mb-8 mt-2">
                <h2 className="text-2xl md:text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-brand-purple to-brand-pink flex justify-center items-center gap-2"><Users className="w-6 h-6 md:w-8 md:h-8 text-brand-purple" /> Kelompok 5</h2>
                <p className="text-brand-purple opacity-60 text-xs md:text-sm mt-1 font-medium">Intelligate Project Contributors</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
                {teamMembers.map((member, idx) => (
                    <div key={idx} className="group bg-white hover:bg-gradient-to-br hover:from-brand-purple/5 hover:to-brand-pink/5 border-2 border-gray-100 hover:border-brand-purple/30 p-3 md:p-4 rounded-2xl transition-all duration-300 hover:-translate-y-1 hover:shadow-lg flex flex-col items-center text-center">
                        
                        {/* LOGIKA: KALO ADA GAMBAR, TAMPILKAN GAMBAR. KALO GAK ADA, TAMPILKAN ICON */}
                        <div className="w-16 h-16 md:w-20 md:h-20 rounded-full flex items-center justify-center shadow-md mb-3 group-hover:scale-110 transition-transform overflow-hidden border-2 border-brand-purple/10 bg-white">
                            {member.image ? (
                                // Tampilkan Foto Asli (Object Cover biar bulat sempurna)
                                <img 
                                    src={member.image} 
                                    alt={member.name} 
                                    className="w-full h-full object-cover"
                                />
                            ) : (
                                // Tampilkan Icon Default (Jika foto kosong)
                                <div className="w-full h-full bg-gradient-to-br from-brand-purple/10 to-brand-pink/10 flex items-center justify-center">
                                    <User className="w-8 h-8 text-brand-purple" />
                                </div>
                            )}
                        </div>

                        <h3 className="font-bold text-gray-800 text-sm md:text-base group-hover:text-brand-purple leading-tight">{member.name}</h3>
                        
                        <div className="flex items-center gap-1 mt-1 justify-center">
                            {/* Ikon Tas Kecil untuk Jabatan */}
                            <p className="text-[10px] md:text-xs text-brand-pink font-bold uppercase tracking-wide">{member.role}</p>
                        </div>
                        
                        <p className="text-[10px] md:text-xs text-gray-400 font-mono bg-gray-50 px-2 py-0.5 rounded mt-2 border group-hover:border-brand-purple/20">{member.nim}</p>
                    </div>
                ))}
            </div>

            <div className="mt-6 md:mt-8 text-center border-t border-gray-100 pt-4">
                <p className="text-[10px] md:text-xs text-gray-400 flex items-center justify-center gap-1">Made with <Heart className="w-3 h-3 text-brand-pink fill-brand-pink animate-pulse" /> by Intelligate Team</p>
            </div>
          </div>
        </div>
      )}

      {/* DASHBOARD CONTENT */}
      <div className="max-w-6xl mx-auto space-y-6 mt-8">
        
        {/* HEADER */}
        <div className="flex flex-col md:flex-row justify-between items-center bg-white p-6 rounded-2xl shadow-sm border border-gray-100 animate-in slide-in-from-top-4 gap-4">
          <div className="text-center md:text-left">
            <h1 className="text-2xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-brand-purple to-brand-pink">AI Secure Gate</h1>
            <div className="flex justify-center md:justify-start items-center gap-2 mt-1">
              <span className={`px-3 py-0.5 rounded-full text-xs font-bold uppercase ${role === 'admin' ? 'bg-gradient-to-r from-brand-purple/20 to-brand-purple/10 text-brand-purple' : 'bg-gradient-to-r from-brand-pink/20 to-brand-pink/10 text-brand-pink'}`}>{role}</span>
              <p className="text-gray-600 text-sm font-medium">{currentUser.email}</p>
            </div>
          </div>
          <button onClick={handleLogout} className="flex items-center gap-2 text-brand-coral hover:text-white font-bold text-sm bg-brand-coral/10 px-4 py-2 rounded-xl md:bg-transparent md:p-0 transition-all active:scale-95 hover:bg-gradient-to-r hover:from-brand-coral hover:to-red-500 md:hover:bg-none md:hover:text-brand-coral/80"><LogOut className="w-4 h-4" /> Keluar</button>
        </div>

        {/* ADMIN USER MANAGEMENT */}
        {role === 'admin' && (
            <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border-2 border-brand-purple/10">
                <h2 className="text-lg md:text-xl font-bold mb-4 flex items-center gap-2 text-brand-purple"><Users className="w-5 h-5" /> User Management</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-h-80 overflow-y-auto pr-2 scrollbar-hide">
                    {allUsers.filter(u => u.email !== currentUser.email).map((u) => (
                        <div key={u.id} className={`p-4 rounded-xl border-2 shadow-sm flex flex-col justify-between transition-all hover:shadow-md ${!u.is_approved ? 'bg-brand-yellow/5 border-brand-yellow/30' : 'bg-white border-gray-100 hover:border-brand-purple/30'}`}>
                            <div className="mb-3">
                                <div className="flex justify-between items-start">
                                    <p className="font-bold text-gray-900 text-sm">{u.username}</p>
                                    {!u.is_approved ? (<span className="bg-gradient-to-r from-brand-yellow/20 to-brand-yellow/10 text-brand-yellow text-[10px] px-3 py-0.5 rounded-full font-bold">PENDING</span>) : (<span className="bg-gradient-to-r from-brand-pink/20 to-brand-pink/10 text-brand-pink text-[10px] px-3 py-0.5 rounded-full font-bold">ACTIVE</span>)}
                                </div>
                                <p className="text-xs text-gray-500 truncate">{u.email}</p>
                            </div>
                            <div className="space-y-2">
                                <div className="flex items-center justify-between bg-gray-50 p-2 rounded-lg border border-gray-200">
                                    <span className="text-xs text-gray-500 font-bold">Max Plat:</span>
                                    {editingLimitId === u.id ? (
                                        <div className="flex items-center gap-1">
                                            <input type="number" className="w-10 p-1 text-xs border rounded text-center font-bold focus:border-brand-purple outline-none" value={tempLimitVal} onChange={(e) => setTempLimitVal(parseInt(e.target.value))} autoFocus />
                                            <button onClick={() => saveLimit(u.id)} className="p-1 bg-brand-pink text-white rounded hover:bg-opacity-90 transition-colors"><Save className="w-3 h-3" /></button>
                                        </div>
                                    ) : (
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-bold text-gray-800">{u.max_vehicles || 3}</span>
                                            <button onClick={() => { setEditingLimitId(u.id); setTempLimitVal(u.max_vehicles || 3); }} className="text-brand-purple hover:text-opacity-80 transition-colors"><Edit className="w-3 h-3" /></button>
                                        </div>
                                    )}
                                </div>
                                {!u.is_approved && (
                                    <button onClick={() => approveUser(u.id, u.username)} className="w-full bg-gradient-to-r from-brand-yellow to-orange-400 hover:from-brand-yellow/90 hover:to-orange-400/90 text-white font-bold py-2 rounded-xl text-xs flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm"><CheckSquare className="w-3 h-3" /> Setujui</button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        )}

        {/* GRID LAYOUT UTAMA */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 md:gap-8">
          
          {/* KOLOM KIRI: LOGS */}
          <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-100 animate-in slide-in-from-left-4">
            <h2 className="text-lg md:text-xl font-bold mb-4 flex items-center gap-2 text-brand-purple"><RefreshCw className="w-5 h-5" /> Live Access Logs</h2>
            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1 custom-scrollbar">
              {logs.length === 0 && <p className="text-gray-400 text-center py-4 text-sm font-medium">Belum ada data log.</p>}
              {logs.map((log) => (
                <div key={log.id} className={`flex justify-between items-center p-3 rounded-xl border-2 transition-all ${log.status === 'GRANTED' ? 'bg-brand-pink/5 border-brand-pink/20 hover:border-brand-pink/40' : 'bg-brand-coral/5 border-brand-coral/20 hover:border-brand-coral/40'}`}>
                  <div className="flex items-center gap-3">
                    {log.status === 'GRANTED' ? <ShieldCheck className="w-6 h-6 md:w-8 md:h-8 text-brand-pink flex-shrink-0" /> : <ShieldAlert className="w-6 h-6 md:w-8 md:h-8 text-brand-coral flex-shrink-0" />}
                    <div>
                      <p className="font-bold text-gray-900 text-sm md:text-base">{log.plate_text || 'UNKNOWN'}</p>
                      <p className="text-[10px] md:text-xs text-gray-500 font-medium">{new Date(log.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-[10px] md:text-xs font-extrabold text-white ${log.status === 'GRANTED' ? 'bg-gradient-to-r from-brand-pink to-purple-400' : 'bg-gradient-to-r from-brand-coral to-red-500'}`}>{log.status}</span>
                </div>
              ))}
            </div>
          </div>

          {/* KOLOM KANAN: KENDARAAN */}
          <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-gray-100 animate-in slide-in-from-right-4">
            <h2 className="text-lg md:text-xl font-bold mb-4 flex items-center gap-2 text-brand-purple"><Car className="w-5 h-5" /> {role === 'admin' ? 'Semua Kendaraan' : 'Kendaraan Saya'}</h2>
            
            {role === 'user' && plates.length >= myLimit ? (
              <div className="mb-4 bg-brand-yellow/10 border-2 border-brand-yellow p-3 rounded-xl text-brand-yellow text-xs md:text-sm font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 flex-shrink-0" /> Kuota Penuh! Batas: {myLimit}.
              </div>
            ) : (
              <form onSubmit={handleAddPlate} className="mb-6 bg-brand-purple/5 p-4 rounded-2xl border-2 border-brand-purple/10 flex flex-col gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input type="text" placeholder="Plat (B 1234 CD)" className="p-2 border-2 border-gray-200 rounded-xl text-sm text-black font-medium w-full focus:border-brand-purple outline-none transition-all focus:ring-2 focus:ring-brand-purple/20" value={newPlate} onChange={(e) => setNewPlate(e.target.value)} required />
                  <input type="text" placeholder="Pemilik (Opsional)" className="p-2 border-2 border-gray-200 rounded-xl text-sm text-black font-medium w-full focus:border-brand-purple outline-none transition-all focus:ring-2 focus:ring-brand-purple/20" value={newOwner} onChange={(e) => setNewOwner(e.target.value)} />
                </div>
                <button disabled={loading} className="bg-gradient-to-r from-brand-purple to-brand-pink text-white py-3 rounded-xl text-sm font-bold hover:from-brand-purple/90 hover:to-brand-pink/90 flex justify-center items-center gap-2 shadow-lg shadow-brand-purple/20 active:scale-95 disabled:opacity-70 transition-all"><Plus className="w-4 h-4" /> Tambah Kendaraan</button>
              </form>
            )}

            <div className="max-h-[400px] overflow-y-auto pr-1 space-y-2">
              {plates.length === 0 && <p className="text-gray-400 text-center text-sm py-4 font-medium">Belum ada kendaraan.</p>}
              {plates.map((plate) => (
                <div key={plate.id} className="flex justify-between items-center p-3 border-b-2 border-gray-100 hover:bg-gray-50 transition-all rounded-lg group">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-gray-900 text-sm md:text-lg">{plate.plate_text}</p>
                        {role === 'admin' && (<span className="text-[10px] bg-brand-purple/10 px-2 py-0.5 rounded-full text-brand-purple font-bold">{plate.profiles?.username || 'User'}</span>)}
                    </div>
                    <p className="text-xs md:text-sm text-gray-500 font-medium">{plate.owner_name || 'Tanpa Nama'}</p>
                  </div>
                  <button onClick={() => initiateDelete(plate.id, plate.plate_text)} className="text-brand-coral/70 hover:text-brand-coral p-2 hover:bg-brand-coral/10 rounded-full active:scale-90 transition-all group-hover:bg-white group-hover:shadow-sm"><Trash2 className="w-5 h-5" /></button>
                </div>
              ))}
            </div>
            
            {role === 'user' && <div className="mt-2 text-right text-[10px] md:text-xs text-brand-purple font-bold">Kuota: {plates.length} / {myLimit} Kendaraan</div>}
          </div>
        </div>
      </div>

      {/* FOOTER MELAYANG (BULAT/KAPSUL) */}
      <footer className="fixed bottom-6 left-0 right-0 flex flex-col items-center justify-center z-50 animate-in slide-in-from-bottom-4 pointer-events-none">
        {/* Container tombol dibuat pointer-events-auto agar bisa diklik, sementara footernya none agar tidak menghalangi klik di area sekitarnya */}
        <button
            onClick={() => setShowCredits(true)}
            className="pointer-events-auto group bg-white/90 backdrop-blur-md text-brand-purple font-bold text-xs md:text-sm shadow-lg shadow-brand-purple/20 rounded-full px-6 py-3 border-2 border-brand-purple/20 transition-all duration-300 flex items-center justify-center gap-2 hover:scale-105 hover:border-brand-pink hover:text-brand-pink hover:shadow-brand-pink/30 active:scale-95"
        >
            <Users className="w-4 h-4 transition-transform group-hover:rotate-12" />
            <span>&copy; 2025 Intelligate</span>
            <span className="opacity-50">|</span>
            <span>Kelompok 5</span>
        </button>
      </footer>

    </div>
  )
}