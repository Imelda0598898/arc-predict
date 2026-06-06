// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract ArcPredict {
    struct PredictEvent {
        address creator;
        string question;
        string optionA;
        string optionB;
        uint256 poolA;
        uint256 poolB;
        uint256 endTime;
        uint8 result; // 0=unresolved, 1=A, 2=B
        bool resolved;
        uint256 createdAt;
    }

    PredictEvent[] public events;
    mapping(uint256 => mapping(address => uint256)) public betsA;
    mapping(uint256 => mapping(address => uint256)) public betsB;
    mapping(uint256 => mapping(address => bool)) public claimed;

    event EventCreated(uint256 indexed id, string question);
    event BetPlaced(uint256 indexed id, address bettor, uint8 option, uint256 amount);
    event EventResolved(uint256 indexed id, uint8 result);
    event WinningsClaimed(uint256 indexed id, address bettor, uint256 amount);

    function create(string calldata question, string calldata optA, string calldata optB, uint256 durationHours) external {
        require(durationHours > 0 && durationHours <= 720, "1-720 hours");
        events.push(PredictEvent(msg.sender, question, optA, optB, 0, 0, block.timestamp + durationHours * 1 hours, 0, false, block.timestamp));
        emit EventCreated(events.length - 1, question);
    }

    function bet(uint256 id, uint8 option) external payable {
        PredictEvent storage e = events[id];
        require(block.timestamp < e.endTime, "Betting closed");
        require(!e.resolved, "Already resolved");
        require(option == 1 || option == 2, "Option 1 or 2");
        require(msg.value > 0, "Amount required");
        if (option == 1) { betsA[id][msg.sender] += msg.value; e.poolA += msg.value; }
        else { betsB[id][msg.sender] += msg.value; e.poolB += msg.value; }
        emit BetPlaced(id, msg.sender, option, msg.value);
    }

    function resolve(uint256 id, uint8 result) external {
        PredictEvent storage e = events[id];
        require(msg.sender == e.creator, "Not creator");
        require(block.timestamp >= e.endTime, "Not ended");
        require(!e.resolved, "Already resolved");
        require(result == 1 || result == 2, "Result 1 or 2");
        e.resolved = true;
        e.result = result;
        emit EventResolved(id, result);
    }

    function claim(uint256 id) external {
        PredictEvent storage e = events[id];
        require(e.resolved, "Not resolved");
        require(!claimed[id][msg.sender], "Already claimed");
        claimed[id][msg.sender] = true;
        uint256 myBet = e.result == 1 ? betsA[id][msg.sender] : betsB[id][msg.sender];
        require(myBet > 0, "No winning bet");
        uint256 winPool = e.result == 1 ? e.poolA : e.poolB;
        uint256 losePool = e.result == 1 ? e.poolB : e.poolA;
        uint256 winnings = myBet + (myBet * losePool / winPool);
        (bool ok,) = payable(msg.sender).call{value: winnings}("");
        require(ok, "Transfer failed");
        emit WinningsClaimed(id, msg.sender, winnings);
    }

    function getEvent(uint256 id) external view returns (PredictEvent memory) { return events[id]; }
    function getMyBets(uint256 id, address user) external view returns (uint256 a, uint256 b) {
        return (betsA[id][user], betsB[id][user]);
    }
    function totalEvents() external view returns (uint256) { return events.length; }
}
