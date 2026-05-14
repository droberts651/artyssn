
import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuthStore } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { ArrowRight, User, Lock, Mail } from "lucide-react";
import { FcGoogle } from "react-icons/fc";
import { supabase } from "@/lib/supabaseClient";
import { authQuotes } from "@/data/authQuotes";

const AuthPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, signup, signInWithGoogle, isLoading, profile } = useAuthStore();
  const [activeTab, setActiveTab] = useState<string>("login");
  const [panelImage, setPanelImage] = useState<string | null>(null);
  const [quote] = useState(() => authQuotes[Math.floor(Math.random() * authQuotes.length)]);

  useEffect(() => {
    const fetchImage = async () => {
      const { data } = await supabase
        .from("items")
        .select("image_url")
        .eq("status", "active")
        .not("image_url", "is", null)
        .limit(50);
      if (data && data.length > 0) {
        const random = data[Math.floor(Math.random() * data.length)];
        setPanelImage(random.image_url);
      }
    };
    fetchImage();
  }, []);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"artist" | "customer">("customer");

  // Redirect once profile is loaded after login
  useEffect(() => {
    if (profile) {
      if (profile.role === "artist") {
        navigate("/artist/dashboard");
      } else if (profile.role === "admin") {
        navigate("/admin/dashboard");
      } else {
        navigate("/");
      }
    }
  }, [profile, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await login(loginEmail, loginPassword);
    // redirect handled by useEffect above
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    await signup(signupEmail, signupPassword, role, fullName);
    // redirect handled by useEffect above
  };

  const handleGoogleSignIn = async () => {
    await signInWithGoogle();
    // redirect handled by AuthCallback for OAuth
  };

  return (
    <>
      <Navbar />
      <div className="min-h-screen bg-neutral-200 py-12">
        <div className="container-custom max-w-3xl mx-auto">
          <div className="bg-white rounded-lg shadow-lg overflow-hidden">
            <div className="grid md:grid-cols-2">
              {/* Login image side */}
              <div className="hidden md:block bg-[#1A4A5C] p-10 relative">
                <div className="relative z-10 h-full flex flex-col justify-between">
                  <div>
                    <h2 className="text-2xl font-bold text-white mb-2">Welcome to Artyssn</h2>
                    <p className="text-white/70 text-sm">
                      Join our community of artists and craft enthusiasts
                    </p>
                  </div>

                  <div className="my-6 rounded-xl overflow-hidden shadow-lg flex-1 max-h-64">
                    {panelImage ? (
                      <img
                        src={panelImage}
                        alt="Handmade craft"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-white/10 rounded-xl" />
                    )}
                  </div>

                  <div className="border-l-2 border-white/30 pl-4">
                    <p className="text-white/80 text-sm italic leading-relaxed">
                      "{quote}"
                    </p>
                  </div>
                </div>
              </div>

              {/* Auth form side */}
              <div className="p-8 md:p-12">
                {/* Google Sign In - Prominently featured at the top */}
                <div className="mb-8">
                  <h2 className="text-2xl font-bold text-center mb-4">Sign in with Google</h2>
                  <Button 
                    type="button" 
                    variant="outline"
                    className="w-full flex items-center justify-center gap-2 py-5"
                    onClick={handleGoogleSignIn}
                    disabled={isLoading}
                  >
                    <FcGoogle className="h-5 w-5" />
                    <span>{isLoading ? "Processing..." : "Continue with Google"}</span>
                  </Button>
                  <div className="relative my-6">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t border-gray-300"></span>
                    </div>
                    <div className="relative flex justify-center text-sm">
                      <span className="px-2 bg-white text-gray-500">Or continue with email</span>
                    </div>
                  </div>
                </div>
                
                <Tabs defaultValue="login" value={activeTab} onValueChange={setActiveTab}>
                  <TabsList className="grid w-full grid-cols-2 mb-8">
                    <TabsTrigger value="login">Login</TabsTrigger>
                    <TabsTrigger value="signup">Sign Up</TabsTrigger>
                  </TabsList>
                  
                  <TabsContent value="login">
                    <form onSubmit={handleLogin} className="space-y-6">
                      <div className="space-y-2">
                        <Label htmlFor="email">Email Address</Label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                            <Mail size={18} />
                          </div>
                          <Input
                            id="email"
                            type="email"
                            placeholder="your.email@example.com"
                            className="pl-10"
                            value={loginEmail}
                            onChange={(e) => setLoginEmail(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex justify-between">
                          <Label htmlFor="password">Password</Label>
                          <a href="#" className="text-sm text-[#4A90A4] hover:underline">
                            Forgot password?
                          </a>
                        </div>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                            <Lock size={18} />
                          </div>
                          <Input
                            id="password"
                            type="password"
                            placeholder="Your password"
                            className="pl-10"
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      <Button 
                        type="submit" 
                        className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                        disabled={isLoading}
                      >
                        {isLoading ? "Signing In..." : "Sign In"}
                        {!isLoading && <ArrowRight className="ml-2" size={16} />}
                      </Button>
                    </form>
                  </TabsContent>
                  
                  <TabsContent value="signup">
                    <form onSubmit={handleSignup} className="space-y-6">
                      <div className="space-y-2">
                        <Label htmlFor="fullName">Full Name</Label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                            <User size={18} />
                          </div>
                          <Input
                            id="fullName"
                            type="text"
                            placeholder="John Doe"
                            className="pl-10"
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="signupEmail">Email Address</Label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                            <Mail size={18} />
                          </div>
                          <Input
                            id="signupEmail"
                            type="email"
                            placeholder="your.email@example.com"
                            className="pl-10"
                            value={signupEmail}
                            onChange={(e) => setSignupEmail(e.target.value)}
                            required
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="signupPassword">Password</Label>
                        <div className="relative">
                          <div className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-gray-400">
                            <Lock size={18} />
                          </div>
                          <Input
                            id="signupPassword"
                            type="password"
                            placeholder="Your password"
                            className="pl-10"
                            value={signupPassword}
                            onChange={(e) => setSignupPassword(e.target.value)}
                            required
                            minLength={6}
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Account Type</Label>
                        <RadioGroup value={role} onValueChange={(value) => setRole(value as "artist" | "customer")}>
                          <div className="flex items-center space-x-2 mb-2">
                            <RadioGroupItem value="customer" id="customer" />
                            <Label htmlFor="customer" className="cursor-pointer">
                              Customer - I want to purchase crafts
                            </Label>
                          </div>
                          <div className="flex items-center space-x-2">
                            <RadioGroupItem value="artist" id="artist" />
                            <Label htmlFor="artist" className="cursor-pointer">
                              Artist - I want to sell my crafts
                            </Label>
                          </div>
                        </RadioGroup>
                      </div>

                      <Button 
                        type="submit" 
                        className="w-full bg-[#4A90A4] hover:bg-[#62A8BC] text-white"
                        disabled={isLoading}
                      >
                        {isLoading ? "Creating Account..." : "Create Account"}
                        {!isLoading && <ArrowRight className="ml-2" size={16} />}
                      </Button>
                    </form>
                  </TabsContent>
                </Tabs>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
};

export default AuthPage;

