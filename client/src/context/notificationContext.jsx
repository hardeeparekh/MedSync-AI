import { API_BASE_URL } from "../config.js";
import { getStoredUser } from "../services/session.js";
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';

const NotificationContext = createContext();

export const useNotification = () => useContext(NotificationContext);

// The server reads the user from the login token.
const authConfig = () => ({
    headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
});

export const NotificationProvider = ({ children }) => {


    const [notifications, setNotifications] = useState([]);



        // Function to call backend to trigger the scheduler (keeps existing endpoint)
        const sendNotification = useCallback(async () => {
                if (!getStoredUser()) return; // prevent call if user not logged in
                try {
                        await axios.post(`${API_BASE_URL}/api/notification/regular-notify`, {}, authConfig());
                } catch (err) {
                        console.error("Error in sending notification:", err?.message || err);
                }
        }, []);


    

        // Fetch today's stored notifications for the current user
        const fetchTodayNotifications = useCallback(async () => {
            if (!getStoredUser()) return [];
            try {
                const response = await axios.post(`${API_BASE_URL}/api/notification/today`, {}, authConfig());
              
                const data = response.data && response.data.data ? response.data.data : [];
                setNotifications(data);
                return data;
            } catch (error) {
                console.error('Error fetching today notifications:', error);
                return [];
            }
        }, []);

    return (
        <NotificationContext.Provider value={{
            notifications,
            sendNotification,
            fetchTodayNotifications
        }}>
            {children}
        </NotificationContext.Provider>
    );
};
