'use client';

import { useEffect, useState } from 'react';
import { socket } from '../../lib/socket.js'; 
import { Gavel, User, IndianRupee, Users, Ban } from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function AuctionRoom() {
  const [player, setPlayer] = useState(null);
  const [currentBid, setCurrentBid] = useState(0);
  const [highestBidderName, setHighestBidderName] = useState('None');
  const [timeLeft, setTimeLeft] = useState(20);
  const [error, setError] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [hasWithdrawn, setHasWithdrawn] = useState(false); // NEW: Track local withdrawal
  const router = useRouter();

  // Team states
  const [myTeamId, setMyTeamId] = useState('');
  const [myTeamName, setMyTeamName] = useState('');
  const [myPurse, setMyPurse] = useState(0);
  
  // Lobby states
  const [remainingPlayers, setRemainingPlayers] = useState(0);

  useEffect(() => {
    const storedTeamId = localStorage.getItem('myTeamId');
    
    if (!storedTeamId) {
      router.push('/');
      return;
    }

    setMyTeamId(storedTeamId);
    setMyTeamName(localStorage.getItem('myTeamName') || '');
    setMyPurse(Number(localStorage.getItem('myPurse')) || 0);

    socket.connect();
    socket.emit('join-room', { teamId: storedTeamId });

    socket.on('team-sync', (data) => {
      setMyPurse(data.purseRemaining);
      localStorage.setItem('myPurse', data.purseRemaining);
    });

    socket.on('lobby-stats', (data) => {
      setRemainingPlayers(data.remainingPlayers);
    });

    socket.on('auction-state', (data) => {
      setPlayer(data.player);
      setCurrentBid(data.highestBid);
      setHighestBidderName(data.highestBidderName);
      setTimeLeft(Math.floor(data.timeLeft / 1000));
      setIsProcessing(false);
      setHasWithdrawn(false); // Reset withdraw status for late joiners
      setError('');
    });

    socket.on('new-player-on-block', (data) => {
      setPlayer(data.player);
      setCurrentBid(data.currentBid);
      setHighestBidderName('None');
      setTimeLeft(Math.floor(data.timeLeft / 1000));
      setIsProcessing(false);
      setHasWithdrawn(false); // Reset withdraw status for new player
      setError('');
    });

    socket.on('bid-processing', () => {
      setIsProcessing(true);
    });

    socket.on('bid-update', (data) => {
      setCurrentBid(data.currentBid);
      setHighestBidderName(data.highestBidderName);
      setTimeLeft(Math.floor(data.timeLeft / 1000));
      setIsProcessing(false); 
      setError('');
      
      // If we are the highest bidder, we shouldn't be in a 'withdrawn' state visually
      if (data.highestBidderName === localStorage.getItem('myTeamName')) {
          setHasWithdrawn(false);
      }
    });

    socket.on('bid-error', (msg) => {
      setError(msg);
      setTimeout(() => setError(''), 3000);
    });

    socket.on('player-sold', (data) => {
      alert(`${data.player.name} sold to ${data.soldTo} for ₹${(data.price / 10000000).toFixed(2)} Cr`);
      if (data.soldToId === storedTeamId) {
        setMyPurse(data.newPurse);
        localStorage.setItem('myPurse', data.newPurse);
      }
      setPlayer(null);
    });

    socket.on('player-unsold', (data) => {
      alert(`${data.player.name} went UNSOLD`);
      setPlayer(null);
    });

    return () => {
      socket.off('team-sync');
      socket.off('lobby-stats');
      socket.off('auction-state');
      socket.off('new-player-on-block');
      socket.off('bid-processing');
      socket.off('bid-update');
      socket.off('bid-error');
      socket.off('player-sold');
      socket.off('player-unsold');
      socket.disconnect();
    };
  }, [router]);

  useEffect(() => {
    if (!player || timeLeft <= 0 || isProcessing) return; 
    const interval = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [player, timeLeft, isProcessing]);

  const placeBid = (amount) => {
    if (!myTeamId) return setError("Team identity not found. Please re-join the room.");
    socket.emit('place-bid', { teamId: myTeamId, bidAmount: amount });
  };

  const handleWithdraw = () => {
    if (!myTeamId) return;
    setHasWithdrawn(true);
    socket.emit('withdraw', { teamId: myTeamId });
  };

  // --- WAITING ROOM UI ---
  if (!player) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-gray-950 text-white p-4 relative overflow-hidden">
        <div className="absolute top-[-20%] left-[-10%] w-96 h-96 bg-blue-900/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="mb-8 md:mb-12 text-center z-10 px-4">
          <h1 className="text-2xl md:text-4xl font-black mb-6 animate-pulse text-blue-500">
            Waiting for Admin to start the next player...
          </h1>
          <div className="inline-flex items-center bg-gray-900 border border-gray-800 px-4 md:px-6 py-2 md:py-3 rounded-full shadow-lg">
            <Users className="w-4 h-4 md:w-5 md:h-5 text-gray-400 mr-2 md:mr-3" />
            <p className="text-sm md:text-base text-gray-300 font-semibold">
              Players remaining: <span className="text-white font-black ml-1 md:ml-2 text-lg md:text-xl">{remainingPlayers}</span>
            </p>
          </div>
        </div>

        <div className="z-10 bg-gray-900 border border-gray-800 p-6 md:p-8 rounded-3xl shadow-2xl w-full max-w-sm md:max-w-md text-center">
           <h2 className="text-xs md:text-sm font-bold text-gray-500 uppercase tracking-widest mb-2">Your Franchise</h2>
           <h3 className="text-2xl md:text-3xl font-black text-white mb-6 md:mb-8">{myTeamName}</h3>
           
           <div className="bg-gray-950 p-4 md:p-6 rounded-2xl border border-gray-800/50">
             <p className="text-gray-500 text-[10px] md:text-xs font-bold uppercase tracking-wider mb-2">Remaining Purse</p>
             <p className="text-3xl md:text-4xl font-black text-green-400 flex justify-center items-center">
               <IndianRupee className="w-6 h-6 md:w-8 md:h-8 mr-1"/> {(myPurse / 10000000).toFixed(2)} Cr
             </p>
           </div>
        </div>
      </div>
    );
  }

  // --- LIVE AUCTION ROOM UI ---
  return (
    <div className="min-h-screen bg-gray-950 text-white p-4 md:p-8">
      {/* Top Bar: Team Info & Remaining Players (Mobile Responsive) */}
      <div className="flex flex-col sm:flex-row justify-between items-center bg-gray-900 p-4 rounded-xl mb-6 md:mb-8 border border-gray-800 shadow-lg space-y-4 sm:space-y-0">
        <div className="flex flex-col sm:flex-row items-center space-y-2 sm:space-y-0 sm:space-x-6">
          <h2 className="text-lg md:text-xl font-bold text-blue-400 text-center sm:text-left">{myTeamName}</h2>
          <span className="flex items-center bg-gray-800 border border-gray-700 px-3 py-1 rounded-full text-xs md:text-sm font-bold text-gray-300">
            <Users className="w-3 h-3 md:w-4 md:h-4 mr-2 text-gray-400" />
            {remainingPlayers} Left
          </span>
        </div>
        <h2 className="text-lg md:text-xl font-bold text-green-400 flex items-center">
          Purse: <IndianRupee className="w-4 h-4 md:w-5 md:h-5 mr-1"/> {(myPurse / 10000000).toFixed(2)} Cr
        </h2>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
        
        {/* Left Column: Player Card (Mobile Responsive) */}
        <div className="lg:col-span-2 bg-gray-900 rounded-2xl p-6 md:p-8 border border-gray-800 relative overflow-hidden flex flex-col justify-center">
          <div className="absolute top-0 right-0 bg-yellow-500 text-black font-bold px-3 py-1 md:px-4 rounded-bl-xl text-xs md:text-base">
            {player.role}
          </div>
          
          <div className="flex flex-col sm:flex-row items-center sm:items-start space-y-4 sm:space-y-0 sm:space-x-6 text-center sm:text-left mt-4 sm:mt-0">
            <div className="w-24 h-24 md:w-32 md:h-32 bg-gray-800 rounded-full flex items-center justify-center border-4 border-gray-700 shrink-0">
              <User className="w-12 h-12 md:w-16 md:h-16 text-gray-400" />
            </div>
            <div>
              <h1 className="text-3xl md:text-5xl font-black mb-2">{player.name}</h1>
              <span className={`inline-block px-3 py-1 rounded-full text-xs md:text-sm font-semibold mb-3 ${player.isCapped ? 'bg-blue-900 text-blue-300' : 'bg-gray-700 text-gray-300'}`}>
                {player.isCapped ? 'Capped Player' : 'Uncapped Player'}
              </span>
              <p className="text-sm md:text-base text-gray-400">Base Price: ₹{(player.basePrice / 100000).toFixed(2)} Lakhs</p>
            </div>
          </div>
        </div>

        {/* Right Column: Bidding Arena */}
        <div className="bg-gray-900 rounded-2xl p-6 md:p-8 border border-gray-800 flex flex-col items-center text-center">
          
          {/* Timer Display */}
          <div className={`w-20 h-20 md:w-24 md:h-24 rounded-full flex items-center justify-center border-4 mb-4 md:mb-6 transition-colors duration-300 ${isProcessing ? 'border-yellow-500 text-yellow-500' : timeLeft <= 5 ? 'border-red-500 text-red-500 animate-pulse' : 'border-green-500 text-green-500'}`}>
            <span className="text-3xl md:text-4xl font-bold">{isProcessing ? '...' : `${timeLeft}s`}</span>
          </div>

          <p className="text-gray-400 uppercase tracking-widest text-xs md:text-sm font-bold mb-1 md:mb-2">Current Bid</p>
          <h2 className="text-4xl md:text-5xl font-black text-yellow-400 mb-4">₹{(currentBid / 100000).toFixed(2)} L</h2>
          
          <div className="bg-gray-800 px-4 md:px-6 py-2 rounded-full mb-6 md:mb-8 text-sm md:text-base w-full max-w-[250px] truncate">
            <p className="text-gray-300">Top: <span className="font-bold text-white">{highestBidderName}</span></p>
          </div>

          {error && <p className="text-red-500 text-sm md:text-base font-bold mb-4">{error}</p>}

          {/* Quick Bid & Withdraw Buttons */}
          <div className="w-full space-y-3 md:space-y-4">
            {!hasWithdrawn ? (
              <>
                <button 
                  onClick={() => placeBid(currentBid + 2000000)} // +20 Lakhs
                  disabled={isProcessing || timeLeft === 0}
                  className={`w-full font-bold py-3 md:py-4 rounded-xl transition-all flex justify-center items-center group text-sm md:text-base ${isProcessing || timeLeft === 0 ? 'bg-gray-700 text-gray-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/20'}`}
                >
                  <Gavel className="w-4 h-4 md:w-5 md:h-5 mr-2 group-hover:-rotate-12 transition-transform" />
                  {isProcessing ? 'Processing...' : `Bid +₹20L (₹${((currentBid + 2000000) / 100000).toFixed(2)}L)`}
                </button>
                <button 
                  onClick={() => placeBid(currentBid + 5000000)} // +50 Lakhs
                  disabled={isProcessing || timeLeft === 0}
                  className={`w-full font-bold py-3 md:py-4 rounded-xl transition-all text-sm md:text-base ${isProcessing || timeLeft === 0 ? 'bg-gray-700 text-gray-500 cursor-not-allowed' : 'bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-900/20'}`}
                >
                  {isProcessing ? 'Processing...' : `Bid +₹50L (₹${((currentBid + 5000000) / 100000).toFixed(2)}L)`}
                </button>
                <button 
                  onClick={handleWithdraw}
                  disabled={isProcessing || timeLeft === 0}
                  className="w-full mt-2 font-bold py-2 md:py-3 rounded-xl border-2 border-red-900/50 text-red-400 hover:bg-red-900/20 transition-all flex justify-center items-center text-sm"
                >
                  <Ban className="w-4 h-4 mr-2" />
                  Pass / Withdraw
                </button>
              </>
            ) : (
              <div className="w-full bg-gray-800/50 border border-gray-700 py-6 rounded-xl flex flex-col items-center justify-center animate-pulse">
                <Ban className="w-8 h-8 text-red-500/50 mb-2" />
                <p className="text-gray-400 font-bold text-sm">You have passed on this player.</p>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}