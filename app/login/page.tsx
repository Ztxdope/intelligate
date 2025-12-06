'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { useRouter } from 'next/navigation'
import { 
  ShieldCheck, Eye, EyeOff, User, Mail, Lock, 
  CheckCircle, AlertCircle 
} from 'lucide-react'

export default function LoginPage() {
  const router = useRouter()
  
  // --- STATE UTAMA ---
  const [isSignUp, setIsSignUp] = useState(false)
  const [loading, setLoading] = useState(false)
  
  // State Form
  const [loginInput, setLoginInput] = useState('') 
  const [emailRegister, setEmailRegister] = useState('')
  const [usernameRegister, setUsernameRegister] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [agreeToS, setAgreeToS] = useState(false)
  
  // State UI
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  // --- STATE POPUP ---
  const [popup, setPopup] = useState({
    show: false,
    message: '',
    type: 'success' 
  })

  const showPopup = (msg: string, type: 'success' | 'error' = 'success') => {
    setPopup({ show: true, message: msg, type })
  }
  
  const closePopup = () => setPopup({ ...popup, show: false })

  const validatePassword = (pwd: string) => {
    const regex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_0-9]).{6,}$/
    return regex.test(pwd)
  }

  // --- HANDLE AUTH ---
  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      if (isSignUp) {
        // === REGISTER ===
        if (password !== confirmPassword) throw new Error('Password konfirmasi tidak cocok!')
        if (!validatePassword(password)) throw new Error('Password kurang kuat (Wajib: Huruf Besar, Kecil, & Simbol).')
        if (!agreeToS) throw new Error('Anda harus menyetujui Terms of Service.')
        if (!usernameRegister) throw new Error('Username wajib diisi.')
        if (!emailRegister.includes('@')) throw new Error('Email tidak valid.')

        // Cek Username
        const { data: existingUser } = await supabase
          .from('profiles')
          .select('username')
          .eq('username', usernameRegister)
          .single()
        
        if (existingUser) throw new Error('Username sudah terpakai, cari yang lain.')

        // Daftar
        const { data: authData, error: authError } = await supabase.auth.signUp({
          email: emailRegister,
          password,
        })
        if (authError) throw authError

        // Simpan Profile
        if (authData.user) {
          await supabase
            .from('profiles')
            .update({ 
                username: usernameRegister,
                is_approved: false // Pending
            })
            .eq('id', authData.user.id)
        }

        showPopup('Pendaftaran berhasil! Tunggu verifikasi Admin agar bisa login.', 'success')
        
        setIsSignUp(false)
        setPassword('')
        setConfirmPassword('')

      } else {
        // === LOGIN ===
        let finalEmail = loginInput.trim()
        const isEmail = finalEmail.includes('@')

        if (!isEmail) {
            const { data: profile, error } = await supabase
                .from('profiles')
                .select('email')
                .eq('username', finalEmail) 
                .single()

            if (error || !profile) throw new Error('Username tidak ditemukan.')
            finalEmail = profile.email
        }

        const { data: loginData, error } = await supabase.auth.signInWithPassword({
          email: finalEmail,
          password,
        })
        
        if (error) throw error

        // Cek Approval
        if (loginData.user) {
            const { data: profileCheck } = await supabase
                .from('profiles')
                .select('is_approved')
                .eq('id', loginData.user.id)
                .single()
            
            if (profileCheck && profileCheck.is_approved === false) {
                await supabase.auth.signOut()
                throw new Error('Akun Anda belum diverifikasi oleh Admin.')
            }
        }
        
        router.push('/') 
      }
    } catch (error: any) {
      showPopup(error.message, 'error')
    } finally {
      setLoading(false)
    }
  }

  return (
    // BACKGROUND RADIAL GRADIENT (Sama dengan Dashboard)
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-gray-50 via-brand-purple/5 to-gray-100 flex items-center justify-center p-4 font-sans relative animate-in fade-in duration-500">
      
      {/* POPUP MODAL */}
      {popup.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-purple/20 backdrop-blur-sm transition-opacity animate-in fade-in duration-300">
          <div className="bg-white p-6 rounded-2xl shadow-2xl w-80 max-w-[90%] transform scale-100 animate-in zoom-in-95 duration-200 flex flex-col items-center text-center border-t-4 border-brand-purple">
            <div className={`mb-4 p-3 rounded-full ${popup.type === 'success' ? 'bg-brand-pink/10 text-brand-pink' : 'bg-brand-coral/10 text-brand-coral'}`}>
              {popup.type === 'success' ? (
                <CheckCircle className="w-10 h-10" />
              ) : (
                <AlertCircle className="w-10 h-10" />
              )}
            </div>
            <h3 className={`text-lg font-bold mb-2 ${popup.type === 'success' ? 'text-brand-pink' : 'text-brand-coral'}`}>
              {popup.type === 'success' ? 'Berhasil!' : 'Gagal'}
            </h3>
            <p className="text-gray-600 text-sm mb-6 leading-relaxed">
              {popup.message}
            </p>
            <button 
              onClick={closePopup}
              className="w-full py-2.5 rounded-xl font-bold text-white bg-gradient-to-r from-brand-purple to-brand-pink hover:from-brand-purple/90 hover:to-brand-pink/90 transition-all shadow-md active:scale-95"
            >
              OK, Mengerti
            </button>
          </div>
        </div>
      )}

      {/* FORM LOGIN CARD */}
      <div className="bg-white p-8 rounded-3xl shadow-xl w-full max-w-md animate-in fade-in slide-in-from-bottom-4 duration-500 border border-white/50">
        
        {/* LOGO HEADER */}
        <div className="flex flex-col items-center mb-8">
          <div className="bg-brand-purple/10 p-4 rounded-full mb-3 shadow-inner">
            <ShieldCheck className="w-12 h-12 text-brand-purple" />
          </div>
          <h1 className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-brand-purple to-brand-pink">
            {isSignUp ? 'Buat Akun Baru' : 'Selamat Datang'}
          </h1>
          <p className="text-gray-500 text-sm mt-1 font-medium">
            {isSignUp ? 'Lengkapi data diri Anda' : 'Masuk ke AI Secure Gate'}
          </p>
        </div>
        
        <form onSubmit={handleAuth} className="space-y-5">
          
          {isSignUp && (
            <>
              {/* Input Username */}
              <div className="relative group">
                <User className="absolute left-3 top-3.5 w-5 h-5 text-gray-400 group-focus-within:text-brand-purple transition-colors" />
                <input
                  type="text"
                  placeholder="Username"
                  className="w-full pl-10 p-3 border-2 border-gray-100 rounded-xl focus:outline-none focus:border-brand-purple text-black transition-all bg-gray-50 focus:bg-white"
                  value={usernameRegister}
                  onChange={(e) => setUsernameRegister(e.target.value)}
                />
              </div>
              {/* Input Email */}
              <div className="relative group">
                <Mail className="absolute left-3 top-3.5 w-5 h-5 text-gray-400 group-focus-within:text-brand-purple transition-colors" />
                <input
                  type="email"
                  placeholder="Email Address"
                  className="w-full pl-10 p-3 border-2 border-gray-100 rounded-xl focus:outline-none focus:border-brand-purple text-black transition-all bg-gray-50 focus:bg-white"
                  value={emailRegister}
                  onChange={(e) => setEmailRegister(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          {!isSignUp && (
            // Input Login (Hybrid)
            <div className="relative group">
              <User className="absolute left-3 top-3.5 w-5 h-5 text-gray-400 group-focus-within:text-brand-purple transition-colors" />
              <input
                type="text"
                placeholder="Email atau Username"
                className="w-full pl-10 p-3 border-2 border-gray-100 rounded-xl focus:outline-none focus:border-brand-purple text-black transition-all bg-gray-50 focus:bg-white"
                value={loginInput}
                onChange={(e) => setLoginInput(e.target.value)}
                required
              />
            </div>
          )}

          {/* Input Password */}
          <div className="relative group">
            <Lock className="absolute left-3 top-3.5 w-5 h-5 text-gray-400 group-focus-within:text-brand-purple transition-colors" />
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              className="w-full pl-10 pr-10 p-3 border-2 border-gray-100 rounded-xl focus:outline-none focus:border-brand-purple text-black transition-all bg-gray-50 focus:bg-white"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-3.5 text-gray-400 hover:text-brand-purple transition-colors"
            >
              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          </div>
          
          {isSignUp && (
            <>
              <p className="text-[10px] text-gray-400 px-1 -mt-2">
                *Min. 6 karakter, Huruf Besar, Kecil, & Simbol
              </p>
              {/* Input Confirm Password */}
              <div className="relative group">
                <Lock className="absolute left-3 top-3.5 w-5 h-5 text-gray-400 group-focus-within:text-brand-purple transition-colors" />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Ulangi Password"
                  className="w-full pl-10 pr-10 p-3 border-2 border-gray-100 rounded-xl focus:outline-none focus:border-brand-purple text-black transition-all bg-gray-50 focus:bg-white"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-3.5 text-gray-400 hover:text-brand-purple transition-colors"
                >
                  {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                </button>
              </div>

              {/* Checkbox ToS */}
              <div className="flex items-start gap-2 mt-2 pl-1">
                <input 
                  type="checkbox" 
                  id="tos" 
                  className="mt-1 w-4 h-4 accent-brand-purple rounded cursor-pointer"
                  checked={agreeToS}
                  onChange={(e) => setAgreeToS(e.target.checked)}
                />
                <label htmlFor="tos" className="text-xs text-gray-500 cursor-pointer select-none">
                  Saya menyetujui <span className="text-brand-purple font-bold hover:underline">Terms of Service</span>.
                </label>
              </div>
            </>
          )}

          {/* TOMBOL UTAMA GRADIENT */}
          <button 
            disabled={loading}
            className="w-full bg-gradient-to-r from-brand-purple to-brand-pink text-white py-3.5 rounded-xl font-bold transition-all shadow-lg shadow-brand-purple/20 hover:shadow-brand-purple/40 hover:scale-[1.02] active:scale-95 disabled:opacity-70 disabled:cursor-not-allowed mt-4"
          >
            {loading ? 'Memproses...' : (isSignUp ? 'Daftar Sekarang' : 'Masuk Akun')}
          </button>
        </form>

        {/* Switch Login/Register */}
        <p className="text-center mt-8 text-sm text-gray-500">
          {isSignUp ? 'Sudah punya akun? ' : 'Belum punya akun? '}
          <button 
            onClick={() => {
              setIsSignUp(!isSignUp)
              setPassword('')
              setConfirmPassword('')
              setLoginInput('')
              setEmailRegister('')
              setUsernameRegister('')
            }}
            className="text-brand-purple font-bold hover:text-brand-pink hover:underline transition-colors"
          >
            {isSignUp ? 'Login di sini' : 'Daftar di sini'}
          </button>
        </p>

      </div>
    </div>
  )
}