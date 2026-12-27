const DEMO_MATCH = {
  id: 'demo',
  name: 'Mumbai Strikers vs Chennai Titans — Live T20',
  totalOvers: 20,
  teamA: {
    name: 'Mumbai Strikers',
    shortName: 'MUM',
    color: '#2563eb',
    batters: [
      'Aarav Sharma',
      'Rohan Verma',
      'Kabir Nair',
      'Dev Patel',
      'Ishaan Malhotra',
      'Siddharth Rao',
      'Karan Deshmukh',
      'Vikram Joshi',
      'Arjun Mehta',
      'Nikhil Kapoor',
      'Yash Kulkarni',
    ],
    bowlers: [
      'Vikram Joshi',
      'Arjun Mehta',
      'Nikhil Kapoor',
      'Yash Kulkarni',
      'Siddharth Rao',
      'Karan Deshmukh',
    ],
  },
  teamB: {
    name: 'Chennai Titans',
    shortName: 'CHN',
    color: '#f59e0b',
    batters: [
      'Karthik Subramanian',
      'Pranav Iyer',
      'Aditya Krishnan',
      'Varun Reddy',
      'Surya Menon',
      'Deepak Sundaram',
      'Harshavardhan R',
      'Tarun Balaji',
      'Manoj Venkat',
      'Ravi Chandran',
      'Ashwin Narayan',
    ],
    bowlers: [
      'Tarun Balaji',
      'Manoj Venkat',
      'Ravi Chandran',
      'Ashwin Narayan',
      'Deepak Sundaram',
      'Harshavardhan R',
    ],
  },
};

const MATCH_CATALOG = [DEMO_MATCH];

function getTeamsForMatch(matchId, battingTeamName) {
  const config = MATCH_CATALOG.find((m) => m.id === matchId) || DEMO_MATCH;
  if (battingTeamName === config.teamB.name) {
    return { batting: config.teamB, bowling: config.teamA };
  }
  return { batting: config.teamA, bowling: config.teamB };
}

function getTeamMeta(teamName) {
  if (teamName === DEMO_MATCH.teamA.name) {
    return { name: DEMO_MATCH.teamA.name, shortName: DEMO_MATCH.teamA.shortName, color: DEMO_MATCH.teamA.color };
  }
  if (teamName === DEMO_MATCH.teamB.name) {
    return { name: DEMO_MATCH.teamB.name, shortName: DEMO_MATCH.teamB.shortName, color: DEMO_MATCH.teamB.color };
  }
  const words = (teamName || 'TM').split(/\s+/);
  const shortName = words.length > 1
    ? words.slice(0, 3).map((w) => w[0]).join('').toUpperCase()
    : (teamName || 'TM').slice(0, 3).toUpperCase();
  return { name: teamName, shortName, color: '#22c55e' };
}

module.exports = {
  DEMO_MATCH,
  MATCH_CATALOG,
  getTeamsForMatch,
  getTeamMeta,
};
