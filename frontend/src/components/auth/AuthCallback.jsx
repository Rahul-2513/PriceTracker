import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

export default function AuthCallback() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const success = searchParams.get('success');
    const token = searchParams.get('token');
    const userParam = searchParams.get('user');
    const error = searchParams.get('error');
    const status = (success === 'true' && token)
        ? 'Authentication successful! Redirecting...'
        : `Error: ${error || 'Authentication failed'}`;

    useEffect(() => {
        if (success === 'true' && token) {
            localStorage.setItem('accessToken', token);

            if (userParam) {
                try {
                    const userData = JSON.parse(decodeURIComponent(userParam));
                    localStorage.setItem('user', JSON.stringify(userData));
                } catch (err) {
                    console.error('Error parsing user data:', err);
                }
            }

            navigate('/dashboard', { replace: true });
        } else {
            const errorMessage = error || 'Authentication failed';
            console.error('OAuth error:', errorMessage);

            const timer = setTimeout(() => {
                navigate('/login?error=' + encodeURIComponent(errorMessage), { replace: true });
            }, 2000);
            return () => clearTimeout(timer);
        }
    }, [navigate, success, token, userParam, error]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-zinc-50 px-4">
            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-sm p-8 max-w-sm w-full text-center">
                <div className="w-9 h-9 border-2 border-zinc-200 border-t-indigo-600 rounded-full animate-spin mx-auto mb-4"></div>
                <h1 className="text-base font-semibold text-zinc-900 mb-1">Signing you in</h1>
                <p className="text-sm text-zinc-500">{status}</p>
            </div>
        </div>
    );
}
