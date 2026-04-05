'use client';

import { useEffect, useState } from 'react';
import { socket } from '../../lib/socket.js';
import { Play, CheckCircle, XCircle, Clock, IndianRupee, Users } from 'lucide-react';

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000';

export default function AdminDashboard() {
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activePlayerId, setActivePlayerId] = useState(null);

  // 1. Fetch all players on load
  const fetchPlayers = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/admin/players`);
      const data = await res.json();
      setPlayers(data);
      setLoading(false);
    } catch (error) {
      console.error('Failed to fetch players:', error);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlayers();
    socket.connect();

    // Listen for auction end to refresh the list automatically
    socket.on('player-sold', () => {
      fetchPlayers();
      setActivePlayerId(null); // Release the button lock
    });
    
    socket.on('player-unsold', () => {
      fetchPlayers();
      setActivePlayerId(null); // Release the button lock
    });

    return () => {
      socket.off('player-sold');
      socket.off('player-unsold');
      socket.disconnect();
    };
  }, []);

  // 2. Trigger the auction for a specific player
  const startAuction = (playerId, playerName) => {
    if (confirm(`Are you sure you want to bring ${playerName} onto the block?`)) {
      setActivePlayerId(playerId);
      socket.emit('admin-start-player', { playerId });
      
      // Fallback unlock after 25s just in case the socket misses the return event
      setTimeout(() => setActivePlayerId(null), 25000);
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'sold':
        return <span className="flex items-center text-green-400 bg-green-900/30 px-3 py-1 rounded-full text-xs font-bold border border-green-800"><CheckCircle className="w-3 h-3 mr-1"/> SOLD</span>;
      case 'unsold':
        return <span className="flex items-center text-red-400 bg-red-900/30 px-3 py-1 rounded-full text-xs font-bold border border-red-800"><XCircle className="w-3 h-3 mr-1"/> UNSOLD</span>;
      default:
        return <span className="flex items-center text-yellow-400 bg-yellow-900/30 px-3 py-1 rounded-full text-xs font-bold border border-yellow-800"><Clock className="w-3 h-3 mr-1"/> UPCOMING</span>;
    }
  };

  // Helper to render a single player row to avoid duplicate code
  const renderPlayerRow = (player) => (
    <tr key={player._id} className="hover:bg-gray-800/50 transition-colors">
      <td className="p-5 font-mono text-gray-500">#{player.auctionOrder}</td>
      <td className="p-5 font-bold text-lg">{player.name}</td>
      <td className="p-5">
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-gray-300">{player.role}</span>
          <span className="text-xs text-gray-500">{player.isCapped ? 'Capped' : 'Uncapped'}</span>
        </div>
      </td>
      <td className="p-5 font-mono text-yellow-500">
        ₹{(player.basePrice / 100000).toFixed(2)} L
      </td>
      <td className="p-5">
        {getStatusBadge(player.status)}
      </td>
      <td className="p-5 text-right">
        {player.status !== 'sold' && (
          <button
            onClick={() => startAuction(player._id, player.name)}
            disabled={activePlayerId === player._id}
            className={`inline-flex items-center px-4 py-2 rounded-lg font-bold transition-all ${
              activePlayerId === player._id 
                ? 'bg-blue-900/50 text-blue-400 cursor-not-allowed border border-blue-900/50'
                : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/20'
            }`}
          >
            {activePlayerId === player._id ? (
              <>On Block...</>
            ) : (
              <>
                <Play className="w-4 h-4 mr-2" fill="currentColor" />
                Start Bid
              </>
            )}
          </button>
        )}
        {player.status === 'sold' && (
          <span className="text-gray-500 font-mono text-sm">
            Sold for ₹{(player.soldPrice / 100000).toFixed(2)} L
          </span>
        )}
      </td>
    </tr>
  );

  // Helper to render sections for UPCOMING players
  const renderCategorySection = (title, isCapped, role) => {
    // STRICT FILTER: Only show players who are 'upcoming' (not sold, not unsold)
    const categoryPlayers = players.filter(
      (p) => p.isCapped === isCapped && p.role === role && p.status === 'upcoming'
    );

    if (categoryPlayers.length === 0) return null;

    return (
      <div className="mb-10">
        <h2 className="text-xl font-bold text-blue-400 mb-4 px-2 uppercase tracking-wider border-l-4 border-blue-500 ml-2">
          {title}
        </h2>
        <div className="bg-gray-900 rounded-2xl border border-gray-800 overflow-hidden shadow-xl mb-6">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-950/50 border-b border-gray-800 text-gray-400 uppercase text-xs tracking-wider">
                <th className="p-5 font-bold">Order</th>
                <th className="p-5 font-bold">Player Name</th>
                <th className="p-5 font-bold">Role</th>
                <th className="p-5 font-bold">Base Price</th>
                <th className="p-5 font-bold">Status</th>
                <th className="p-5 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {categoryPlayers.map(renderPlayerRow)}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // Helper to render the Unsold and Sold sections at the bottom
  const renderFinishedPlayers = (status, title, colorClass, borderColorClass) => {
    const filtered = players.filter(p => p.status === status);
    if (filtered.length === 0) return null;

    return (
      <div className="mt-16 pt-8 border-t border-gray-800">
        <h2 className={`text-2xl font-black ${colorClass} mb-6 px-2 uppercase tracking-widest border-l-4 ${borderColorClass} ml-2`}>
          {title}
        </h2>
        <div className="bg-gray-900 rounded-2xl border border-gray-800 overflow-hidden shadow-xl mb-6 opacity-90 hover:opacity-100 transition-opacity">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-950/50 border-b border-gray-800 text-gray-400 uppercase text-xs tracking-wider">
                <th className="p-5 font-bold">Order</th>
                <th className="p-5 font-bold">Player Name</th>
                <th className="p-5 font-bold">Role</th>
                <th className="p-5 font-bold">Base Price</th>
                <th className="p-5 font-bold">Status</th>
                <th className="p-5 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {filtered.map(renderPlayerRow)}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  if (loading) {
    return <div className="flex h-screen items-center justify-center bg-gray-950 text-white font-bold text-xl">Loading Master Roster...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white p-8">
      {/* Header */}
      <div className="flex justify-between items-center mb-10 border-b border-gray-800 pb-6">
        <div>
          <h1 className="text-4xl font-black text-white flex items-center">
            <Users className="w-10 h-10 mr-4 text-blue-500" />
            Auction Control Center
          </h1>
          <p className="text-gray-400 mt-2 ml-14">Manage players and trigger live bidding</p>
        </div>
        
        {/* Quick Stats */}
        <div className="flex space-x-4">
          <div className="bg-gray-900 border border-gray-800 p-4 rounded-xl text-center min-w-[120px]">
            <p className="text-gray-400 text-sm font-bold">Total Players</p>
            <p className="text-2xl font-black text-white">{players.length}</p>
          </div>
          <div className="bg-gray-900 border border-gray-800 p-4 rounded-xl text-center min-w-[120px]">
            <p className="text-gray-400 text-sm font-bold">Sold</p>
            <p className="text-2xl font-black text-green-400">
              {players.filter(p => p.status === 'sold').length}
            </p>
          </div>
        </div>
      </div>

      {/* 1. CAPPED SECTIONS */}
      {renderCategorySection("Capped Batsmen", true, "Batsman")}
      {renderCategorySection("Capped Bowlers", true, "Bowler")}
      {renderCategorySection("Capped Allrounders", true, "Allrounder")}
      {renderCategorySection("Capped Wicketkeepers", true, "Wicketkeeper")}

      {/* 2. UNCAPPED SECTIONS */}
      {renderCategorySection("Uncapped Batsmen", false, "Batsman")}
      {renderCategorySection("Uncapped Bowlers", false, "Bowler")}
      {renderCategorySection("Uncapped Allrounders", false, "Allrounder")}
      {renderCategorySection("Uncapped Wicketkeepers", false, "Wicketkeeper")}

      {/* 3. UNSOLD (Round 2 Pool) */}
      {renderFinishedPlayers('unsold', "Unsold Players (Round 2)", "text-red-400", "border-red-500")}

      {/* 4. SOLD (History) */}
      {renderFinishedPlayers('sold', "Auction History (Sold)", "text-green-400", "border-green-500")}

    </div>
  );
}